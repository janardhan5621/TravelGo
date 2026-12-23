"""TravelGo - Cloud-Based Travel Booking System (Single-file Flask + Boto3 backend).

Supports two strictly separated operating modes via APP_MODE environment variable:
  - APP_MODE=local (default): Persistent JSON storage in instance/demo_data.json
    and local notification simulation (no AWS credentials required).
  - APP_MODE=aws: Amazon DynamoDB (Users, Destinations, TravelPackages, Bookings)
    and Amazon SNS using Boto3's default credential provider chain (EC2 IAM Role).
"""

from __future__ import annotations

import hmac
import json
import os
import re
import secrets
import tempfile
import threading
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from functools import wraps
from pathlib import Path
from typing import Any

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from flask import (
    Flask,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)
from werkzeug.security import check_password_hash, generate_password_hash

try:
    import boto3
    from boto3.dynamodb.conditions import Key
    from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError
    BOTO3_AVAILABLE = True
except ImportError:
    boto3 = None  # type: ignore[assignment]
    Key = None  # type: ignore[assignment]
    BotoCoreError = Exception  # type: ignore[misc,assignment]
    ClientError = Exception  # type: ignore[misc,assignment]
    NoCredentialsError = Exception  # type: ignore[misc,assignment]
    BOTO3_AVAILABLE = False

# ---------------------------------------------------------------------------
# Configuration & Constants
# ---------------------------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
INSTANCE_DIR = BASE_DIR / "instance"
DEMO_DATA_FILE = INSTANCE_DIR / "demo_data.json"

APP_MODE = os.environ.get("APP_MODE", "local").strip().lower()
if APP_MODE not in {"local", "aws"}:
    APP_MODE = "local"

AWS_REGION = os.environ.get("AWS_REGION", "us-east-1").strip()
USERS_TABLE = os.environ.get("USERS_TABLE", "TravelGo-Users").strip()
DESTINATIONS_TABLE = os.environ.get("DESTINATIONS_TABLE", "TravelGo-Destinations").strip()
PACKAGES_TABLE = os.environ.get("PACKAGES_TABLE", "TravelGo-TravelPackages").strip()
BOOKINGS_TABLE = os.environ.get("BOOKINGS_TABLE", "TravelGo-Bookings").strip()
TRANSPORT_TABLE = os.environ.get("TRANSPORT_TABLE", "TravelGo-Transport").strip()
HOTELS_TABLE = os.environ.get("HOTELS_TABLE", "TravelGo-Hotels").strip()
DRIVERS_TABLE = os.environ.get("DRIVERS_TABLE", "TravelGo-Drivers").strip()
VEHICLES_TABLE = os.environ.get("VEHICLES_TABLE", "TravelGo-Vehicles").strip()
VEHICLE_LOCATIONS_TABLE = os.environ.get("VEHICLE_LOCATIONS_TABLE", "TravelGo-VehicleLocations").strip()
RIDE_BOOKINGS_TABLE = os.environ.get("RIDE_BOOKINGS_TABLE", "TravelGo-RideBookings").strip()
PAYMENTS_TABLE = os.environ.get("PAYMENTS_TABLE", "TravelGo-Payments").strip()
SAVED_PLACES_TABLE = os.environ.get("SAVED_PLACES_TABLE", "TravelGo-SavedPlaces").strip()
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "").strip()
ADMIN_SETUP_CODE = os.environ.get("ADMIN_SETUP_CODE", "").strip()
APP_URL = os.environ.get("APP_URL", "").strip()

ALLOWED_BOOKING_STATUSES = {"Confirmed", "Pending", "Completed", "Cancelled"}
ALLOWED_TRANSPORT_MODES = {"bus", "train", "flight"}
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

_data_lock = threading.Lock()
_bearer_tokens: dict[str, str] = {}

app = Flask(__name__, template_folder="templates", static_folder="static")
app.config["SECRET_KEY"] = os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32)
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = APP_URL.lower().startswith("https://")
app.config["MAX_CONTENT_LENGTH"] = 2 * 1024 * 1024  # 2 MB request cap


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def sanitize_image_url(value: Any, default: str = "/static/images/santorini.jpg") -> str:
    """Allow only safe relative static paths or http(s) URLs."""
    raw = str(value or "").strip()
    if not raw:
        return default
    if raw.startswith("/static/") or raw.startswith("/src/assets/"):
        if ".." in raw:
            return default
        return raw
    if raw.startswith("https://") or raw.startswith("http://"):
        return raw
    return default


def resolve_flask_image(item: dict[str, Any]) -> str:
    flask_img = item.get("flask_image")
    if isinstance(flask_img, str) and flask_img.startswith("/static/"):
        return flask_img
    img = str(item.get("image") or "")
    mapping = {
        "santorini": "/static/images/santorini.jpg",
        "kyoto": "/static/images/kyoto.jpg",
        "swiss": "/static/images/swiss-alps.jpg",
        "bali": "/static/images/bali.jpg",
        "kerala": "/static/images/kerala.jpg",
        "amalfi": "/static/images/amalfi.jpg",
    }
    lower = img.lower()
    for key, path in mapping.items():
        if key in lower:
            return path
    return sanitize_image_url(img)


def decimal_to_native(obj: Any) -> Any:
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    if isinstance(obj, list):
        return [decimal_to_native(x) for x in obj]
    if isinstance(obj, dict):
        return {k: decimal_to_native(v) for k, v in obj.items()}
    return obj


def safe_user_dict(user: dict[str, Any] | None) -> dict[str, Any] | None:
    if not user:
        return None
    return {
        "user_id": user["user_id"],
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "phone": user.get("phone", ""),
        "role": user.get("role", "user"),
        "created_at": user.get("created_at", ""),
    }


def validate_date(value: Any) -> str | None:
    s = str(value or "").strip()
    if not DATE_RE.match(s):
        return None
    try:
        datetime.strptime(s, "%Y-%m-%d")
        return s
    except ValueError:
        return None


def parse_positive_int(value: Any, min_val: int = 1, max_val: int = 10000) -> int | None:
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        return None
    if parsed < min_val or parsed > max_val:
        return None
    return parsed


def parse_positive_number(value: Any, min_val: float = 0.0, max_val: float = 1_000_000.0) -> float | None:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    if parsed < min_val or parsed > max_val:
        return None
    return round(parsed, 2)


# ---------------------------------------------------------------------------
# Local JSON Storage Engine (APP_MODE=local)
# ---------------------------------------------------------------------------

def default_demo_data() -> dict[str, Any]:
    return {
        "users": [],
        "destinations": [],
        "packages": [],
        "coupons": [],
        "bookings": [],
        "transport": [],
        "hotels": [],
        "notifications": [],
        "reviews": [],
        "wishlists": [],
        "itineraries": [],
        "drivers": [],
        "vehicles": [],
        "vehicle_locations": [],
        "ride_bookings": [],
        "payments": [],
        "saved_places": [],
    }


def load_local_data() -> dict[str, Any]:
    INSTANCE_DIR.mkdir(parents=True, exist_ok=True)
    if not DEMO_DATA_FILE.exists():
        data = default_demo_data()
        save_local_data(data)
        return data
    with DEMO_DATA_FILE.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    for key in (
        "users",
        "destinations",
        "packages",
        "coupons",
        "bookings",
        "transport",
        "hotels",
        "notifications",
        "reviews",
        "wishlists",
        "itineraries",
        "drivers",
        "vehicles",
        "vehicle_locations",
        "ride_bookings",
        "payments",
        "saved_places",
    ):
        if key not in data or not isinstance(data[key], list):
            data[key] = []
    return data


def save_local_data(data: dict[str, Any]) -> None:
    INSTANCE_DIR.mkdir(parents=True, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix="demo_data_", suffix=".json", dir=str(INSTANCE_DIR))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2)
        os.replace(tmp_path, DEMO_DATA_FILE)
    finally:
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


# ---------------------------------------------------------------------------
# AWS DynamoDB & SNS Helpers (APP_MODE=aws — default credential chain)
# ---------------------------------------------------------------------------

def _get_dynamodb_resource():
    if not BOTO3_AVAILABLE:
        raise RuntimeError("boto3 is not installed. Run: pip install -r requirements.txt")
    return boto3.resource("dynamodb", region_name=AWS_REGION)


def _get_sns_client():
    if not BOTO3_AVAILABLE:
        raise RuntimeError("boto3 is not installed. Run: pip install -r requirements.txt")
    return boto3.client("sns", region_name=AWS_REGION)


def _dynamo_table(name: str):
    return _get_dynamodb_resource().Table(name)


# ---------------------------------------------------------------------------
# Unified Data Access Layer (strictly separates local vs aws mode)
# ---------------------------------------------------------------------------

def db_list_users() -> list[dict[str, Any]]:
    if APP_MODE == "aws":
        resp = _dynamo_table(USERS_TABLE).scan()
        return decimal_to_native(resp.get("Items", []))
    with _data_lock:
        return list(load_local_data()["users"])


def db_get_user_by_id(user_id: str) -> dict[str, Any] | None:
    if APP_MODE == "aws":
        resp = _dynamo_table(USERS_TABLE).get_item(Key={"user_id": user_id})
        item = resp.get("Item")
        return decimal_to_native(item) if item else None
    with _data_lock:
        for u in load_local_data()["users"]:
            if u["user_id"] == user_id:
                return dict(u)
    return None


def db_get_user_by_email(email: str) -> dict[str, Any] | None:
    target = email.strip().lower()
    if APP_MODE == "aws":
        table = _dynamo_table(USERS_TABLE)
        try:
            resp = table.query(
                IndexName="email-index",
                KeyConditionExpression=Key("email").eq(target),
            )
            items = resp.get("Items", [])
        except ClientError:
            resp = table.scan()
            items = [x for x in resp.get("Items", []) if str(x.get("email", "")).lower() == target]
        return decimal_to_native(items[0]) if items else None
    with _data_lock:
        for u in load_local_data()["users"]:
            if str(u.get("email", "")).lower() == target:
                return dict(u)
    return None


def db_create_user(user: dict[str, Any]) -> dict[str, Any]:
    if APP_MODE == "aws":
        _dynamo_table(USERS_TABLE).put_item(Item=user)
        return user
    with _data_lock:
        data = load_local_data()
        data["users"].append(user)
        save_local_data(data)
    return user


def db_update_user(user_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    if APP_MODE == "aws":
        table = _dynamo_table(USERS_TABLE)
        existing = db_get_user_by_id(user_id)
        if not existing:
            return None
        existing.update(updates)
        table.put_item(Item=existing)
        return existing
    with _data_lock:
        data = load_local_data()
        for idx, u in enumerate(data["users"]):
            if u["user_id"] == user_id:
                data["users"][idx].update(updates)
                save_local_data(data)
                return dict(data["users"][idx])
    return None


def db_has_admin() -> bool:
    return any(u.get("role") == "admin" for u in db_list_users())


def db_list_destinations() -> list[dict[str, Any]]:
    if APP_MODE == "aws":
        resp = _dynamo_table(DESTINATIONS_TABLE).scan()
        items = decimal_to_native(resp.get("Items", []))
    else:
        with _data_lock:
            items = [dict(d) for d in load_local_data()["destinations"]]
    for item in items:
        item["display_image"] = resolve_flask_image(item)
    return sorted(items, key=lambda d: d.get("name", ""))


def db_get_destination(destination_id: str) -> dict[str, Any] | None:
    if APP_MODE == "aws":
        resp = _dynamo_table(DESTINATIONS_TABLE).get_item(Key={"destination_id": destination_id})
        item = resp.get("Item")
        if not item:
            return None
        item = decimal_to_native(item)
    else:
        with _data_lock:
            item = next((dict(d) for d in load_local_data()["destinations"] if d["destination_id"] == destination_id), None)
        if not item:
            return None
    item["display_image"] = resolve_flask_image(item)
    return item


def db_save_destination(dest: dict[str, Any]) -> dict[str, Any]:
    if APP_MODE == "aws":
        dynamo_item = dict(dest)
        dynamo_item["estimated_budget"] = Decimal(str(dest["estimated_budget"]))
        _dynamo_table(DESTINATIONS_TABLE).put_item(Item=dynamo_item)
    else:
        with _data_lock:
            data = load_local_data()
            for idx, existing in enumerate(data["destinations"]):
                if existing["destination_id"] == dest["destination_id"]:
                    data["destinations"][idx] = dest
                    save_local_data(data)
                    dest = dict(dest)
                    break
            else:
                data["destinations"].append(dest)
                save_local_data(data)
    dest["display_image"] = resolve_flask_image(dest)
    return dest


def db_delete_destination(destination_id: str) -> bool:
    if APP_MODE == "aws":
        existing = db_get_destination(destination_id)
        if not existing:
            return False
        _dynamo_table(DESTINATIONS_TABLE).delete_item(Key={"destination_id": destination_id})
        return True
    with _data_lock:
        data = load_local_data()
        before = len(data["destinations"])
        data["destinations"] = [d for d in data["destinations"] if d["destination_id"] != destination_id]
        if len(data["destinations"]) == before:
            return False
        save_local_data(data)
    return True


def db_list_packages(destination_id: str | None = None) -> list[dict[str, Any]]:
    if APP_MODE == "aws":
        table = _dynamo_table(PACKAGES_TABLE)
        if destination_id:
            try:
                resp = table.query(
                    IndexName="destination-index",
                    KeyConditionExpression=Key("destination_id").eq(destination_id),
                )
                items = resp.get("Items", [])
            except ClientError:
                resp = table.scan()
                items = [x for x in resp.get("Items", []) if x.get("destination_id") == destination_id]
        else:
            resp = table.scan()
            items = resp.get("Items", [])
        return decimal_to_native(items)
    with _data_lock:
        items = [dict(p) for p in load_local_data()["packages"]]
    if destination_id:
        items = [p for p in items if p.get("destination_id") == destination_id]
    return items


def db_get_package(package_id: str) -> dict[str, Any] | None:
    if APP_MODE == "aws":
        resp = _dynamo_table(PACKAGES_TABLE).get_item(Key={"package_id": package_id})
        item = resp.get("Item")
        return decimal_to_native(item) if item else None
    with _data_lock:
        return next((dict(p) for p in load_local_data()["packages"] if p["package_id"] == package_id), None)


def db_save_package(pkg: dict[str, Any]) -> dict[str, Any]:
    if APP_MODE == "aws":
        dynamo_item = dict(pkg)
        dynamo_item["price"] = Decimal(str(pkg["price"]))
        dynamo_item["duration"] = int(pkg["duration"])
        dynamo_item["availability"] = int(pkg["availability"])
        _dynamo_table(PACKAGES_TABLE).put_item(Item=dynamo_item)
        return pkg
    with _data_lock:
        data = load_local_data()
        for idx, existing in enumerate(data["packages"]):
            if existing["package_id"] == pkg["package_id"]:
                data["packages"][idx] = pkg
                save_local_data(data)
                return dict(pkg)
        data["packages"].append(pkg)
        save_local_data(data)
    return dict(pkg)


def db_delete_package(package_id: str) -> bool:
    if APP_MODE == "aws":
        if not db_get_package(package_id):
            return False
        _dynamo_table(PACKAGES_TABLE).delete_item(Key={"package_id": package_id})
        return True
    with _data_lock:
        data = load_local_data()
        before = len(data["packages"])
        data["packages"] = [p for p in data["packages"] if p["package_id"] != package_id]
        if len(data["packages"]) == before:
            return False
        save_local_data(data)
    return True


def db_list_bookings(user_id: str | None = None) -> list[dict[str, Any]]:
    if APP_MODE == "aws":
        table = _dynamo_table(BOOKINGS_TABLE)
        if user_id:
            try:
                resp = table.query(
                    IndexName="user-index",
                    KeyConditionExpression=Key("user_id").eq(user_id),
                )
                items = resp.get("Items", [])
            except ClientError:
                resp = table.scan()
                items = [x for x in resp.get("Items", []) if x.get("user_id") == user_id]
        else:
            resp = table.scan()
            items = resp.get("Items", [])
        items = decimal_to_native(items)
    else:
        with _data_lock:
            items = [dict(b) for b in load_local_data()["bookings"]]
        if user_id:
            items = [b for b in items if b.get("user_id") == user_id]
    return sorted(items, key=lambda b: b.get("created_at", ""), reverse=True)


def db_get_booking(booking_id: str) -> dict[str, Any] | None:
    if APP_MODE == "aws":
        resp = _dynamo_table(BOOKINGS_TABLE).get_item(Key={"booking_id": booking_id})
        item = resp.get("Item")
        return decimal_to_native(item) if item else None
    with _data_lock:
        return next((dict(b) for b in load_local_data()["bookings"] if b["booking_id"] == booking_id), None)


def db_save_booking(booking: dict[str, Any]) -> dict[str, Any]:
    if APP_MODE == "aws":
        dynamo_item = dict(booking)
        dynamo_item["total_price"] = Decimal(str(booking["total_price"]))
        dynamo_item["number_of_travellers"] = int(booking["number_of_travellers"])
        _dynamo_table(BOOKINGS_TABLE).put_item(Item=dynamo_item)
        return booking
    with _data_lock:
        data = load_local_data()
        for idx, existing in enumerate(data["bookings"]):
            if existing["booking_id"] == booking["booking_id"]:
                data["bookings"][idx] = booking
                save_local_data(data)
                return dict(booking)
        data["bookings"].append(booking)
        save_local_data(data)
    return dict(booking)


def db_delete_booking(booking_id: str) -> bool:
    if APP_MODE == "aws":
        if not db_get_booking(booking_id):
            return False
        _dynamo_table(BOOKINGS_TABLE).delete_item(Key={"booking_id": booking_id})
        return True
    with _data_lock:
        data = load_local_data()
        before = len(data["bookings"])
        data["bookings"] = [b for b in data["bookings"] if b["booking_id"] != booking_id]
        if len(data["bookings"]) == before:
            return False
        save_local_data(data)
    return True


# ---------------------------------------------------------------------------
# Transport (Buses, Trains, Flights) & Hotels Data Access (boto3 / local JSON)
# ---------------------------------------------------------------------------

def _to_dynamo_value(obj: Any) -> Any:
    if isinstance(obj, bool):
        return obj
    if isinstance(obj, float):
        return Decimal(str(obj))
    if isinstance(obj, list):
        return [_to_dynamo_value(x) for x in obj]
    if isinstance(obj, dict):
        return {k: _to_dynamo_value(v) for k, v in obj.items()}
    return obj


def compute_seat_codes(listing: dict[str, Any]) -> list[str]:
    layout = listing.get("seat_layout") or {}
    rows = int(layout.get("rows", 8))
    columns = list(layout.get("columns") or ["A", "B", "C", "D"])
    codes: list[str] = []
    for r in range(1, rows + 1):
        for c in columns:
            codes.append(f"{r}{c}")
    return codes


def _enrich_transport(item: dict[str, Any]) -> dict[str, Any]:
    out = dict(item)
    valid_codes = compute_seat_codes(out)
    booked = [s for s in out.get("booked_seats", []) if s in valid_codes]
    out["booked_seats"] = sorted(set(booked))
    out["total_seats"] = len(valid_codes)
    out["available_seats"] = max(0, len(valid_codes) - len(out["booked_seats"]))
    return out


def db_list_transport(mode: str | None = None) -> list[dict[str, Any]]:
    if APP_MODE == "aws":
        table = _dynamo_table(TRANSPORT_TABLE)
        if mode and mode in ALLOWED_TRANSPORT_MODES:
            try:
                resp = table.query(
                    IndexName="mode-index",
                    KeyConditionExpression=Key("mode").eq(mode),
                )
                items = resp.get("Items", [])
            except ClientError:
                resp = table.scan()
                items = [x for x in resp.get("Items", []) if x.get("mode") == mode]
        else:
            resp = table.scan()
            items = resp.get("Items", [])
        items = decimal_to_native(items)
    else:
        with _data_lock:
            items = [dict(t) for t in load_local_data().get("transport", [])]
        if mode and mode in ALLOWED_TRANSPORT_MODES:
            items = [t for t in items if t.get("mode") == mode]
    return [_enrich_transport(x) for x in items]


def db_get_transport(listing_id: str) -> dict[str, Any] | None:
    if APP_MODE == "aws":
        resp = _dynamo_table(TRANSPORT_TABLE).get_item(Key={"listing_id": listing_id})
        item = resp.get("Item")
        return _enrich_transport(decimal_to_native(item)) if item else None
    with _data_lock:
        item = next((dict(t) for t in load_local_data().get("transport", []) if t.get("listing_id") == listing_id), None)
    return _enrich_transport(item) if item else None


def db_save_transport(item: dict[str, Any]) -> dict[str, Any]:
    clean = dict(item)
    clean.pop("total_seats", None)
    clean.pop("available_seats", None)
    if APP_MODE == "aws":
        _dynamo_table(TRANSPORT_TABLE).put_item(Item=_to_dynamo_value(clean))
        return _enrich_transport(clean)
    with _data_lock:
        data = load_local_data()
        col = data.setdefault("transport", [])
        for idx, existing in enumerate(col):
            if existing.get("listing_id") == clean["listing_id"]:
                col[idx] = clean
                save_local_data(data)
                return _enrich_transport(clean)
        col.append(clean)
        save_local_data(data)
    return _enrich_transport(clean)


def db_list_hotels() -> list[dict[str, Any]]:
    if APP_MODE == "aws":
        resp = _dynamo_table(HOTELS_TABLE).scan()
        items = decimal_to_native(resp.get("Items", []))
    else:
        with _data_lock:
            items = [dict(h) for h in load_local_data().get("hotels", [])]
    for h in items:
        h["display_image"] = resolve_flask_image(h)
    return items


def db_get_hotel(hotel_id: str) -> dict[str, Any] | None:
    if APP_MODE == "aws":
        resp = _dynamo_table(HOTELS_TABLE).get_item(Key={"hotel_id": hotel_id})
        item = resp.get("Item")
        if not item:
            return None
        out = decimal_to_native(item)
    else:
        with _data_lock:
            out = next((dict(h) for h in load_local_data().get("hotels", []) if h.get("hotel_id") == hotel_id), None)
        if not out:
            return None
    out["display_image"] = resolve_flask_image(out)
    return out


def db_save_hotel(hotel: dict[str, Any]) -> dict[str, Any]:
    clean = dict(hotel)
    clean.pop("display_image", None)
    if APP_MODE == "aws":
        _dynamo_table(HOTELS_TABLE).put_item(Item=_to_dynamo_value(clean))
    else:
        with _data_lock:
            data = load_local_data()
            col = data.setdefault("hotels", [])
            for idx, existing in enumerate(col):
                if existing.get("hotel_id") == clean["hotel_id"]:
                    col[idx] = clean
                    save_local_data(data)
                    break
            else:
                col.append(clean)
                save_local_data(data)
    clean["display_image"] = resolve_flask_image(clean)
    return clean


def _release_booking_inventory(booking: dict[str, Any]) -> None:
    """Release reserved seats, hotel rooms, or package capacity upon cancellation."""
    btype = str(booking.get("booking_type") or "package").lower()
    if btype in ALLOWED_TRANSPORT_MODES:
        listing_id = str(booking.get("listing_id") or "")
        seats = set(str(s) for s in (booking.get("selected_seats") or []))
        if listing_id and seats:
            listing = db_get_transport(listing_id)
            if listing:
                listing["booked_seats"] = sorted(s for s in listing.get("booked_seats", []) if s not in seats)
                db_save_transport(listing)
        return
    if btype == "hotel":
        hotel_id = str(booking.get("hotel_id") or "")
        rooms_booked = int(booking.get("rooms", 1) or 1)
        if hotel_id and rooms_booked > 0:
            hotel = db_get_hotel(hotel_id)
            if hotel:
                max_rooms = int(hotel.get("total_rooms", hotel.get("available_rooms", 0) + rooms_booked))
                hotel["available_rooms"] = min(max_rooms, int(hotel.get("available_rooms", 0)) + rooms_booked)
                db_save_hotel(hotel)
        return
    pkg_id = str(booking.get("package_id") or "")
    if pkg_id:
        pkg = db_get_package(pkg_id)
        if pkg:
            pkg["availability"] = int(pkg.get("availability", 0)) + int(booking.get("number_of_travellers", 0))
            db_save_package(pkg)


# ---------------------------------------------------------------------------
# Notification Service (Amazon SNS in AWS Mode / Simulation in Local Mode)
# ---------------------------------------------------------------------------

def send_notification(event_type: str, subject: str, message: str, booking_id: str = "") -> dict[str, Any]:
    record = {
        "notification_id": f"ntf-{uuid.uuid4().hex[:10]}",
        "event_type": event_type,
        "subject": subject,
        "message": message,
        "booking_id": booking_id,
        "channel": "aws-sns" if (APP_MODE == "aws" and SNS_TOPIC_ARN) else "local-simulation",
        "status": "simulated",
        "created_at": utc_now_iso(),
    }

    if APP_MODE == "aws" and SNS_TOPIC_ARN:
        try:
            sns = _get_sns_client()
            resp = sns.publish(TopicArn=SNS_TOPIC_ARN, Subject=subject[:100], Message=message)
            record["status"] = "sent"
            record["sns_message_id"] = resp.get("MessageId", "")
            return record
        except (ClientError, NoCredentialsError, BotoCoreError, RuntimeError) as exc:
            record["status"] = "failed"
            record["error"] = str(exc)
            return record

    with _data_lock:
        data = load_local_data()
        data["notifications"].insert(0, record)
        data["notifications"] = data["notifications"][:50]
        save_local_data(data)
    return record


# ---------------------------------------------------------------------------
# Auth & Authorization Helpers
# ---------------------------------------------------------------------------

def get_current_user() -> dict[str, Any] | None:
    user_id = session.get("user_id")
    if not user_id:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
            user_id = _bearer_tokens.get(token)
    if not user_id:
        return None
    try:
        return db_get_user_by_id(user_id)
    except Exception:
        return None


def login_required_api(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required. Please sign in."}), 401
        return fn(user, *args, **kwargs)
    return wrapper


def admin_required_api(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required."}), 401
        if user.get("role") != "admin":
            return jsonify({"error": "Administrator access required."}), 403
        return fn(user, *args, **kwargs)
    return wrapper


def enrich_package(pkg: dict[str, Any], dest_map: dict[str, dict[str, Any]]) -> dict[str, Any]:
    dest = dest_map.get(pkg.get("destination_id", ""))
    out = dict(pkg)
    out["destination_name"] = dest.get("name", "") if dest else ""
    out["destination_country"] = dest.get("country", "") if dest else ""
    out["destination_image"] = resolve_flask_image(dest) if dest else "/static/images/santorini.jpg"
    return out


def enrich_booking(booking: dict[str, Any], pkg_map: dict[str, dict[str, Any]], dest_map: dict[str, dict[str, Any]]) -> dict[str, Any]:
    out = dict(booking)
    btype = str(out.get("booking_type") or "package").lower()
    out["booking_type"] = btype
    if btype in ALLOWED_TRANSPORT_MODES:
        out.setdefault("package_title", f"{out.get('provider', btype.title())} — {out.get('route_label', '')}".strip(" —"))
        out.setdefault("destination_name", out.get("route_label", out.get("destination", "")))
        out["destination_country"] = out.get("travel_class", "")
        out["destination_image"] = "/static/images/swiss-alps.jpg" if btype == "train" else "/static/images/santorini.jpg"
        return out
    if btype == "hotel":
        out.setdefault("package_title", out.get("hotel_name", "Hotel Stay"))
        out.setdefault("destination_name", out.get("hotel_city", ""))
        out["destination_country"] = out.get("room_type", "")
        out["destination_image"] = resolve_flask_image({"image": out.get("hotel_image", "")})
        return out
    pkg = pkg_map.get(out.get("package_id", ""))
    dest = dest_map.get(out.get("destination_id", ""))
    out["package_title"] = pkg.get("title", "Travel Package") if pkg else out.get("package_title", "Travel Package")
    out["destination_name"] = dest.get("name", "Destination") if dest else out.get("destination_name", "Destination")
    out["destination_country"] = dest.get("country", "") if dest else ""
    out["destination_image"] = resolve_flask_image(dest) if dest else "/static/images/santorini.jpg"
    return out


# ---------------------------------------------------------------------------
# Security Headers, CSRF Origin Guard & Global Error Handling
# ---------------------------------------------------------------------------

@app.before_request
def verify_mutation_origin():
    """Verify Origin matches Host for cookie-authenticated state-changing API calls."""
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and request.path.startswith("/api/"):
        if request.headers.get("Authorization", "").startswith("Bearer "):
            return None
        origin = request.headers.get("Origin")
        if origin and session.get("user_id"):
            host = request.headers.get("X-Forwarded-Host") or request.host
            expected_http = f"http://{host}"
            expected_https = f"https://{host}"
            if origin not in {expected_http, expected_https}:
                return jsonify({"error": "Cross-origin request rejected."}), 403
    return None


@app.after_request
def apply_security_headers(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


@app.errorhandler(404)
def handle_404(err):
    if request.path.startswith("/api/"):
        return jsonify({"error": "Requested resource not found."}), 404
    return render_template("index.html", destinations=db_list_destinations()[:6], packages=[], current_user=safe_user_dict(get_current_user()), app_mode=APP_MODE), 404


@app.errorhandler(ClientError)
def handle_aws_client_error(err):
    code = getattr(err, "response", {}).get("Error", {}).get("Code", "AWSClientError")
    app.logger.error("AWS ClientError (%s): %s", code, err)
    return jsonify({"error": f"AWS service error ({code}). Check IAM role permissions and table configuration."}), 502


@app.errorhandler(NoCredentialsError)
def handle_aws_creds_error(_err):
    return jsonify({"error": "AWS credentials not found. Attach an IAM instance profile or switch APP_MODE=local."}), 503


# ---------------------------------------------------------------------------
# HTML Page Routes
# ---------------------------------------------------------------------------

@app.context_processor
def inject_globals():
    return {
        "current_user": safe_user_dict(get_current_user()),
        "app_mode": APP_MODE,
        "sns_configured": bool(APP_MODE == "aws" and SNS_TOPIC_ARN),
    }


@app.route("/")
def page_index():
    destinations = db_list_destinations()
    dest_map = {d["destination_id"]: d for d in destinations}
    packages = [enrich_package(p, dest_map) for p in db_list_packages()][:6]
    return render_template("index.html", destinations=destinations, packages=packages)


@app.route("/login")
def page_login():
    if get_current_user():
        return redirect(url_for("page_profile"))
    return render_template("login.html")


@app.route("/register")
def page_register():
    if get_current_user():
        return redirect(url_for("page_profile"))
    return render_template("register.html")


@app.route("/destinations")
def page_destinations():
    return render_template("destinations.html", destinations=db_list_destinations())


@app.route("/destinations/<destination_id>")
def page_destination_details(destination_id: str):
    dest = db_get_destination(destination_id)
    if not dest:
        return redirect(url_for("page_destinations"))
    packages = db_list_packages(destination_id=destination_id)
    return render_template("destination_details.html", destination=dest, packages=packages)


@app.route("/packages")
def page_packages():
    destinations = db_list_destinations()
    dest_map = {d["destination_id"]: d for d in destinations}
    packages = [enrich_package(p, dest_map) for p in db_list_packages()]
    return render_template("packages.html", packages=packages, destinations=destinations)


@app.route("/search")
def page_search():
    mode = str(request.args.get("mode", "flight")).strip().lower()
    if mode not in ALLOWED_TRANSPORT_MODES:
        mode = "flight"
    listings = _filter_transport(db_list_transport(mode=mode), request.args)
    return render_template("search.html", mode=mode, listings=listings, filters=request.args)


@app.route("/buses")
def page_buses():
    listings = _filter_transport(db_list_transport(mode="bus"), request.args)
    return render_template("search.html", mode="bus", listings=listings, filters=request.args)


@app.route("/trains")
def page_trains():
    listings = _filter_transport(db_list_transport(mode="train"), request.args)
    return render_template("search.html", mode="train", listings=listings, filters=request.args)


@app.route("/flights")
def page_flights():
    listings = _filter_transport(db_list_transport(mode="flight"), request.args)
    return render_template("search.html", mode="flight", listings=listings, filters=request.args)


@app.route("/hotels")
def page_hotels():
    all_hotels = db_list_hotels()
    cities = sorted({h.get("city", "") for h in all_hotels if h.get("city")})
    amenities_set = sorted({a for h in all_hotels for a in h.get("amenities", [])})
    room_types = sorted({r.get("name", "") for h in all_hotels for r in h.get("room_types", []) if r.get("name")})
    filtered = _filter_hotels(all_hotels, request.args)
    return render_template(
        "hotels.html",
        hotels=filtered,
        cities=cities,
        all_amenities=amenities_set,
        room_types=room_types,
        filters=request.args,
        selected_amenities=[a.strip() for a in request.args.getlist("amenities") if a.strip()],
    )


@app.route("/seat-selection/<listing_id>")
def page_seat_selection(listing_id: str):
    listing = db_get_transport(listing_id)
    if not listing:
        return redirect(url_for("page_search"))
    layout = listing.get("seat_layout") or {"rows": 8, "columns": ["A", "B", "C", "D"], "aisle_after": 1}
    return render_template("seat_selection.html", listing=listing, layout=layout)


@app.route("/book-hotel/<hotel_id>")
def page_book_hotel(hotel_id: str):
    hotel = db_get_hotel(hotel_id)
    if not hotel:
        return redirect(url_for("page_hotels"))
    return render_template("hotel_booking.html", hotel=hotel)


@app.route("/booking/<package_id>")
def page_booking(package_id: str):
    pkg = db_get_package(package_id)
    if not pkg:
        return redirect(url_for("page_packages"))
    dest = db_get_destination(pkg.get("destination_id", ""))
    return render_template("booking.html", pkg=pkg, destination=dest)


@app.route("/booking-summary/<booking_id>")
def page_booking_summary(booking_id: str):
    user = get_current_user()
    if not user:
        return redirect(url_for("page_login"))
    booking = db_get_booking(booking_id)
    if not booking:
        return redirect(url_for("page_my_bookings"))
    if booking.get("user_id") != user["user_id"] and user.get("role") != "admin":
        return redirect(url_for("page_my_bookings"))
    dest_map = {d["destination_id"]: d for d in db_list_destinations()}
    pkg_map = {p["package_id"]: p for p in db_list_packages()}
    enriched = enrich_booking(booking, pkg_map, dest_map)
    notifications = []
    if APP_MODE == "local":
        with _data_lock:
            notifications = [n for n in load_local_data().get("notifications", []) if n.get("booking_id") == booking_id]
    return render_template("booking_summary.html", booking=enriched, notifications=notifications)


@app.route("/my-bookings")
def page_my_bookings():
    user = get_current_user()
    if not user:
        return redirect(url_for("page_login"))
    dest_map = {d["destination_id"]: d for d in db_list_destinations()}
    pkg_map = {p["package_id"]: p for p in db_list_packages()}
    bookings = [enrich_booking(b, pkg_map, dest_map) for b in db_list_bookings(user_id=user["user_id"])]
    return render_template("my_bookings.html", bookings=bookings)


@app.route("/profile")
def page_profile():
    user = get_current_user()
    if not user:
        return redirect(url_for("page_login"))
    bookings = db_list_bookings(user_id=user["user_id"])
    return render_template("profile.html", user=safe_user_dict(user), booking_count=len(bookings))


@app.route("/admin")
def page_admin():
    user = get_current_user()
    if not user:
        return redirect(url_for("page_login"))
    if user.get("role") != "admin":
        return redirect(url_for("page_index"))
    return render_template("admin_dashboard.html")


# ---------------------------------------------------------------------------
# API: Authentication & Profile
# ---------------------------------------------------------------------------

@app.route("/api/status", methods=["GET"])
def api_status():
    return jsonify({
        "app": "TravelGo",
        "mode": APP_MODE,
        "aws_region": AWS_REGION if APP_MODE == "aws" else None,
        "sns_configured": bool(APP_MODE == "aws" and SNS_TOPIC_ARN),
        "admin_claimed": db_has_admin(),
        "admin_code_configured": bool(ADMIN_SETUP_CODE),
    })


@app.route("/api/register", methods=["POST"])
def api_register():
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    phone = str(payload.get("phone", "")).strip()

    if len(name) < 2:
        return jsonify({"error": "Please enter your full name (at least 2 characters)."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters long."}), 400
    if db_get_user_by_email(email):
        return jsonify({"error": "An account with this email already exists."}), 409

    user = {
        "user_id": f"usr-{uuid.uuid4().hex[:12]}",
        "name": name,
        "email": email,
        "password_hash": generate_password_hash(password, method="scrypt"),
        "phone": phone,
        "role": "user",
        "created_at": utc_now_iso(),
    }
    db_create_user(user)
    token = secrets.token_urlsafe(32)
    _bearer_tokens[token] = user["user_id"]
    session["user_id"] = user["user_id"]
    return jsonify({"user": safe_user_dict(user), "token": token}), 201


@app.route("/api/login", methods=["POST"])
def api_login():
    payload = request.get_json(silent=True) or {}
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user = db_get_user_by_email(email)
    if not user or not check_password_hash(user.get("password_hash", ""), password):
        return jsonify({"error": "Invalid email or password."}), 401

    token = secrets.token_urlsafe(32)
    _bearer_tokens[token] = user["user_id"]
    session["user_id"] = user["user_id"]
    return jsonify({"user": safe_user_dict(user), "token": token})


@app.route("/api/logout", methods=["POST"])
def api_logout():
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        _bearer_tokens.pop(auth_header[7:].strip(), None)
    session.pop("user_id", None)
    return jsonify({"message": "Signed out successfully."})


@app.route("/api/admin/claim", methods=["POST"])
def api_admin_claim():
    """One-time first-run admin setup when ADMIN_SETUP_CODE is unset and no admin exists."""
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip() or "TravelGo Administrator"
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    setup_code = str(payload.get("setup_code", "")).strip()

    if ADMIN_SETUP_CODE:
        if not hmac.compare_digest(setup_code, ADMIN_SETUP_CODE):
            return jsonify({"error": "Invalid admin setup code."}), 403
    elif db_has_admin():
        return jsonify({"error": "Administrator account has already been configured."}), 403

    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid admin email address."}), 400
    if len(password) < 8:
        return jsonify({"error": "Admin password must be at least 8 characters long."}), 400

    existing = db_get_user_by_email(email)
    if existing:
        updated = db_update_user(existing["user_id"], {
            "role": "admin",
            "password_hash": generate_password_hash(password, method="scrypt"),
            "name": name,
        })
        user = updated or existing
    else:
        user = {
            "user_id": f"adm-{uuid.uuid4().hex[:12]}",
            "name": name,
            "email": email,
            "password_hash": generate_password_hash(password, method="scrypt"),
            "phone": str(payload.get("phone", "")).strip(),
            "role": "admin",
            "created_at": utc_now_iso(),
        }
        db_create_user(user)

    token = secrets.token_urlsafe(32)
    _bearer_tokens[token] = user["user_id"]
    session["user_id"] = user["user_id"]
    return jsonify({"user": safe_user_dict(user), "token": token}), 201


@app.route("/api/profile", methods=["GET", "PUT"])
@login_required_api
def api_profile(user: dict[str, Any]):
    if request.method == "PUT":
        payload = request.get_json(silent=True) or {}
        name = str(payload.get("name", user.get("name", ""))).strip()
        phone = str(payload.get("phone", user.get("phone", ""))).strip()
        if len(name) < 2:
            return jsonify({"error": "Name must be at least 2 characters."}), 400
        updated = db_update_user(user["user_id"], {"name": name, "phone": phone})
        return jsonify({"user": safe_user_dict(updated)})

    bookings = db_list_bookings(user_id=user["user_id"])
    return jsonify({
        "user": safe_user_dict(user),
        "booking_count": len(bookings),
    })


# ---------------------------------------------------------------------------
# API: Destinations
# ---------------------------------------------------------------------------

@app.route("/api/destinations", methods=["GET"])
def api_list_destinations():
    query = str(request.args.get("q", "")).strip().lower()
    country = str(request.args.get("country", "")).strip().lower()
    items = db_list_destinations()
    if query:
        items = [
            d for d in items
            if query in d.get("name", "").lower()
            or query in d.get("country", "").lower()
            or query in d.get("description", "").lower()
        ]
    if country and country != "all":
        items = [d for d in items if d.get("country", "").lower() == country]
    return jsonify({"destinations": items})


@app.route("/api/destinations/<destination_id>", methods=["GET"])
def api_get_destination(destination_id: str):
    dest = db_get_destination(destination_id)
    if not dest:
        return jsonify({"error": "Destination not found."}), 404
    packages = db_list_packages(destination_id=destination_id)
    return jsonify({"destination": dest, "packages": packages})


@app.route("/api/destinations", methods=["POST"])
@admin_required_api
def api_create_destination(_user: dict[str, Any]):
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    country = str(payload.get("country", "")).strip()
    description = str(payload.get("description", "")).strip()
    budget = parse_positive_number(payload.get("estimated_budget"), 50, 100000)

    if len(name) < 2 or len(country) < 2 or len(description) < 10:
        return jsonify({"error": "Name, country, and a clear description are required."}), 400
    if budget is None:
        return jsonify({"error": "Please enter a valid estimated budget."}), 400

    highlights_raw = payload.get("highlights", [])
    if isinstance(highlights_raw, str):
        highlights = [h.strip() for h in highlights_raw.split(",") if h.strip()]
    elif isinstance(highlights_raw, list):
        highlights = [str(h).strip() for h in highlights_raw if str(h).strip()]
    else:
        highlights = []

    image = sanitize_image_url(payload.get("image"), "/static/images/santorini.jpg")
    dest = {
        "destination_id": f"dest-{uuid.uuid4().hex[:8]}",
        "name": name,
        "country": country,
        "region": str(payload.get("region", "")).strip() or "International",
        "description": description,
        "image": image,
        "flask_image": resolve_flask_image({"image": image}),
        "highlights": highlights,
        "best_season": str(payload.get("best_season", "Year-round")).strip() or "Year-round",
        "estimated_budget": budget,
        "created_at": utc_now_iso(),
    }
    saved = db_save_destination(dest)
    return jsonify({"destination": saved}), 201


@app.route("/api/destinations/<destination_id>", methods=["PUT"])
@admin_required_api
def api_update_destination(_user: dict[str, Any], destination_id: str):
    existing = db_get_destination(destination_id)
    if not existing:
        return jsonify({"error": "Destination not found."}), 404
    payload = request.get_json(silent=True) or {}
    if "name" in payload:
        name = str(payload["name"]).strip()
        if len(name) < 2:
            return jsonify({"error": "Name must be at least 2 characters."}), 400
        existing["name"] = name
    if "country" in payload:
        existing["country"] = str(payload["country"]).strip() or existing["country"]
    if "region" in payload:
        existing["region"] = str(payload["region"]).strip() or existing.get("region", "")
    if "description" in payload:
        existing["description"] = str(payload["description"]).strip() or existing["description"]
    if "best_season" in payload:
        existing["best_season"] = str(payload["best_season"]).strip() or existing.get("best_season", "")
    if "estimated_budget" in payload:
        budget = parse_positive_number(payload["estimated_budget"], 50, 100000)
        if budget is None:
            return jsonify({"error": "Invalid estimated budget."}), 400
        existing["estimated_budget"] = budget
    if "image" in payload:
        existing["image"] = sanitize_image_url(payload["image"], existing["image"])
        existing["flask_image"] = resolve_flask_image({"image": existing["image"]})
    if "highlights" in payload:
        raw = payload["highlights"]
        if isinstance(raw, str):
            existing["highlights"] = [h.strip() for h in raw.split(",") if h.strip()]
        elif isinstance(raw, list):
            existing["highlights"] = [str(h).strip() for h in raw if str(h).strip()]
    saved = db_save_destination(existing)
    return jsonify({"destination": saved})


@app.route("/api/destinations/<destination_id>", methods=["DELETE"])
@admin_required_api
def api_delete_destination(_user: dict[str, Any], destination_id: str):
    if not db_delete_destination(destination_id):
        return jsonify({"error": "Destination not found."}), 404
    return jsonify({"message": "Destination deleted."})


# ---------------------------------------------------------------------------
# API: Travel Packages
# ---------------------------------------------------------------------------

@app.route("/api/packages", methods=["GET"])
def api_list_packages():
    q = str(request.args.get("q", "")).strip().lower()
    destination_id = str(request.args.get("destination_id", "")).strip()
    max_budget = request.args.get("max_budget")
    travellers = request.args.get("travellers")
    travel_date = request.args.get("date")
    sort_by = str(request.args.get("sort", "price_asc")).strip().lower()

    dest_map = {d["destination_id"]: d for d in db_list_destinations()}
    items = [enrich_package(p, dest_map) for p in db_list_packages(destination_id=destination_id or None)]

    if q:
        items = [
            p for p in items
            if q in p.get("title", "").lower()
            or q in p.get("destination_name", "").lower()
            or q in p.get("destination_country", "").lower()
            or q in p.get("description", "").lower()
        ]
    if max_budget not in (None, ""):
        cap = parse_positive_number(max_budget, 0, 1_000_000)
        if cap is not None and cap > 0:
            items = [p for p in items if float(p.get("price", 0)) <= cap]
    if travellers not in (None, ""):
        cnt = parse_positive_int(travellers, 1, 50)
        if cnt is not None:
            items = [p for p in items if int(p.get("availability", 0)) >= cnt]
    if travel_date:
        valid_d = validate_date(travel_date)
        if valid_d:
            items = [p for p in items if not p.get("start_date") or p["start_date"] <= valid_d]

    if sort_by == "price_desc":
        items.sort(key=lambda p: float(p.get("price", 0)), reverse=True)
    elif sort_by == "duration_asc":
        items.sort(key=lambda p: int(p.get("duration", 0)))
    elif sort_by == "duration_desc":
        items.sort(key=lambda p: int(p.get("duration", 0)), reverse=True)
    elif sort_by == "title":
        items.sort(key=lambda p: p.get("title", "").lower())
    else:
        items.sort(key=lambda p: float(p.get("price", 0)))

    return jsonify({"packages": items})


@app.route("/api/packages/<package_id>", methods=["GET"])
def api_get_package(package_id: str):
    pkg = db_get_package(package_id)
    if not pkg:
        return jsonify({"error": "Travel package not found."}), 404
    dest_map = {d["destination_id"]: d for d in db_list_destinations()}
    return jsonify({"package": enrich_package(pkg, dest_map)})


@app.route("/api/packages", methods=["POST"])
@admin_required_api
def api_create_package(_user: dict[str, Any]):
    payload = request.get_json(silent=True) or {}
    destination_id = str(payload.get("destination_id", "")).strip()
    title = str(payload.get("title", "")).strip()
    description = str(payload.get("description", "")).strip()
    price = parse_positive_number(payload.get("price"), 20, 500000)
    duration = parse_positive_int(payload.get("duration"), 1, 90)
    availability = parse_positive_int(payload.get("availability"), 0, 500)

    if not db_get_destination(destination_id):
        return jsonify({"error": "Please select a valid destination."}), 400
    if len(title) < 3 or len(description) < 10:
        return jsonify({"error": "Title and description are required."}), 400
    if price is None or duration is None or availability is None:
        return jsonify({"error": "Valid price, duration, and availability are required."}), 400

    inc_raw = payload.get("inclusions", [])
    if isinstance(inc_raw, str):
        inclusions = [x.strip() for x in inc_raw.split(",") if x.strip()]
    elif isinstance(inc_raw, list):
        inclusions = [str(x).strip() for x in inc_raw if str(x).strip()]
    else:
        inclusions = []

    pkg = {
        "package_id": f"pkg-{uuid.uuid4().hex[:8]}",
        "destination_id": destination_id,
        "title": title,
        "description": description,
        "price": price,
        "duration": duration,
        "duration_label": f"{duration} Days / {max(1, duration - 1)} Nights",
        "availability": availability,
        "inclusions": inclusions,
        "start_date": validate_date(payload.get("start_date")) or utc_now_iso()[:10],
        "created_at": utc_now_iso(),
    }
    saved = db_save_package(pkg)
    return jsonify({"package": saved}), 201


@app.route("/api/packages/<package_id>", methods=["PUT"])
@admin_required_api
def api_update_package(_user: dict[str, Any], package_id: str):
    existing = db_get_package(package_id)
    if not existing:
        return jsonify({"error": "Travel package not found."}), 404
    payload = request.get_json(silent=True) or {}
    if "title" in payload:
        title = str(payload["title"]).strip()
        if len(title) < 3:
            return jsonify({"error": "Title must be at least 3 characters."}), 400
        existing["title"] = title
    if "description" in payload:
        existing["description"] = str(payload["description"]).strip() or existing["description"]
    if "price" in payload:
        price = parse_positive_number(payload["price"], 20, 500000)
        if price is None:
            return jsonify({"error": "Invalid package price."}), 400
        existing["price"] = price
    if "duration" in payload:
        duration = parse_positive_int(payload["duration"], 1, 90)
        if duration is None:
            return jsonify({"error": "Invalid duration."}), 400
        existing["duration"] = duration
        existing["duration_label"] = f"{duration} Days / {max(1, duration - 1)} Nights"
    if "availability" in payload:
        availability = parse_positive_int(payload["availability"], 0, 500)
        if availability is None:
            return jsonify({"error": "Invalid availability value."}), 400
        existing["availability"] = availability
    if "inclusions" in payload:
        raw = payload["inclusions"]
        if isinstance(raw, str):
            existing["inclusions"] = [x.strip() for x in raw.split(",") if x.strip()]
        elif isinstance(raw, list):
            existing["inclusions"] = [str(x).strip() for x in raw if str(x).strip()]
    saved = db_save_package(existing)
    return jsonify({"package": saved})


@app.route("/api/packages/<package_id>", methods=["DELETE"])
@admin_required_api
def api_delete_package(_user: dict[str, Any], package_id: str):
    if not db_delete_package(package_id):
        return jsonify({"error": "Travel package not found."}), 404
    return jsonify({"message": "Travel package deleted."})


# ---------------------------------------------------------------------------
# API: Bookings (Ownership Protected & Server-Side Price Calculation)
# ---------------------------------------------------------------------------

@app.route("/api/bookings", methods=["POST"])
@login_required_api
def api_create_booking(user: dict[str, Any]):
    payload = request.get_json(silent=True) or {}
    package_id = str(payload.get("package_id", "")).strip()
    travel_date = validate_date(payload.get("travel_date"))
    travellers = parse_positive_int(payload.get("number_of_travellers"), 1, 20)
    traveller_name = str(payload.get("traveller_name", user.get("name", ""))).strip()
    traveller_email = str(payload.get("traveller_email", user.get("email", ""))).strip().lower()
    traveller_phone = str(payload.get("traveller_phone", user.get("phone", ""))).strip()
    special_requests = str(payload.get("special_requests", "")).strip()[:500]

    if not package_id:
        return jsonify({"error": "Please select a travel package."}), 400
    pkg = db_get_package(package_id)
    if not pkg:
        return jsonify({"error": "Selected travel package was not found."}), 404
    if not travel_date:
        return jsonify({"error": "Please choose a valid travel date (YYYY-MM-DD)."}), 400
    if travellers is None:
        return jsonify({"error": "Number of travellers must be between 1 and 20."}), 400
    available = int(pkg.get("availability", 0))
    if travellers > available:
        return jsonify({"error": f"Only {available} seat(s) remain for this package."}), 409
    if not traveller_name or not EMAIL_RE.match(traveller_email):
        return jsonify({"error": "Valid lead traveller name and email are required."}), 400

    # Authoritative server-side total price calculation
    total_price = round(float(pkg["price"]) * travellers, 2)
    booking = {
        "booking_id": f"TRV-{uuid.uuid4().hex[:8].upper()}",
        "user_id": user["user_id"],
        "package_id": pkg["package_id"],
        "destination_id": pkg["destination_id"],
        "package_title": pkg["title"],
        "traveller_name": traveller_name,
        "traveller_email": traveller_email,
        "traveller_phone": traveller_phone,
        "travel_date": travel_date,
        "number_of_travellers": travellers,
        "unit_price": float(pkg["price"]),
        "total_price": total_price,
        "special_requests": special_requests,
        "booking_status": "Confirmed",
        "created_at": utc_now_iso(),
    }

    pkg["availability"] = available - travellers
    db_save_package(pkg)
    saved = db_save_booking(booking)

    notification = send_notification(
        event_type="booking_confirmed",
        subject=f"TravelGo Booking Confirmed: {saved['booking_id']}",
        message=(
            f"Hello {traveller_name}, your booking {saved['booking_id']} for "
            f"{pkg['title']} on {travel_date} ({travellers} traveller(s)) is confirmed. "
            f"Total amount: ${total_price:,.2f}."
        ),
        booking_id=saved["booking_id"],
    )
    return jsonify({"booking": saved, "notification": notification}), 201


@app.route("/api/bookings", methods=["GET"])
@login_required_api
def api_list_bookings(user: dict[str, Any]):
    dest_map = {d["destination_id"]: d for d in db_list_destinations()}
    pkg_map = {p["package_id"]: p for p in db_list_packages()}
    raw = db_list_bookings(user_id=None if user.get("role") == "admin" and request.args.get("all") == "1" else user["user_id"])
    return jsonify({"bookings": [enrich_booking(b, pkg_map, dest_map) for b in raw]})


@app.route("/api/bookings/<booking_id>", methods=["GET"])
@login_required_api
def api_get_booking(user: dict[str, Any], booking_id: str):
    booking = db_get_booking(booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.get("user_id") != user["user_id"] and user.get("role") != "admin":
        return jsonify({"error": "Access denied."}), 403
    dest_map = {d["destination_id"]: d for d in db_list_destinations()}
    pkg_map = {p["package_id"]: p for p in db_list_packages()}
    return jsonify({"booking": enrich_booking(booking, pkg_map, dest_map)})


@app.route("/api/bookings/<booking_id>", methods=["PUT"])
@login_required_api
def api_update_booking(user: dict[str, Any], booking_id: str):
    booking = db_get_booking(booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.get("user_id") != user["user_id"] and user.get("role") != "admin":
        return jsonify({"error": "Access denied."}), 403
    if booking.get("booking_status") == "Cancelled":
        return jsonify({"error": "Cancelled bookings cannot be modified."}), 400

    payload = request.get_json(silent=True) or {}
    if "travel_date" in payload:
        new_date = validate_date(payload["travel_date"])
        if not new_date:
            return jsonify({"error": "Invalid travel date."}), 400
        booking["travel_date"] = new_date
    if "special_requests" in payload:
        booking["special_requests"] = str(payload["special_requests"]).strip()[:500]
    if "booking_status" in payload and payload["booking_status"] == "Cancelled":
        booking["booking_status"] = "Cancelled"
        _release_booking_inventory(booking)
        send_notification(
            event_type="booking_cancelled",
            subject=f"TravelGo Booking Cancelled: {booking['booking_id']}",
            message=f"Booking {booking['booking_id']} has been cancelled.",
            booking_id=booking["booking_id"],
        )

    saved = db_save_booking(booking)
    return jsonify({"booking": saved})


@app.route("/api/bookings/<booking_id>", methods=["DELETE"])
@login_required_api
def api_cancel_booking(user: dict[str, Any], booking_id: str):
    booking = db_get_booking(booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    if booking.get("user_id") != user["user_id"] and user.get("role") != "admin":
        return jsonify({"error": "Access denied."}), 403
    if booking.get("booking_status") == "Cancelled":
        return jsonify({"booking": booking, "message": "Booking is already cancelled."})

    booking["booking_status"] = "Cancelled"
    booking["cancelled_at"] = utc_now_iso()
    db_save_booking(booking)
    _release_booking_inventory(booking)

    notification = send_notification(
        event_type="booking_cancelled",
        subject=f"TravelGo Booking Cancelled: {booking['booking_id']}",
        message=f"Booking {booking['booking_id']} for {booking.get('package_title', 'package')} has been cancelled and seats released.",
        booking_id=booking["booking_id"],
    )
    return jsonify({"booking": booking, "notification": notification, "message": "Booking cancelled."})


# ---------------------------------------------------------------------------
# API: Admin Dashboard & Booking Management
# ---------------------------------------------------------------------------

@app.route("/api/admin/dashboard", methods=["GET"])
@admin_required_api
def api_admin_dashboard(_user: dict[str, Any]):
    users = db_list_users()
    destinations = db_list_destinations()
    packages = db_list_packages()
    bookings = db_list_bookings()
    total_revenue = round(sum(float(b.get("total_price", 0)) for b in bookings if b.get("booking_status") != "Cancelled"), 2)
    confirmed_count = sum(1 for b in bookings if b.get("booking_status") == "Confirmed")
    cancelled_count = sum(1 for b in bookings if b.get("booking_status") == "Cancelled")
    notifications = []
    if APP_MODE == "local":
        with _data_lock:
            notifications = list(load_local_data().get("notifications", [])[:20])

    return jsonify({
        "stats": {
            "total_users": len(users),
            "total_destinations": len(destinations),
            "total_packages": len(packages),
            "total_bookings": len(bookings),
            "confirmed_bookings": confirmed_count,
            "cancelled_bookings": cancelled_count,
            "total_revenue": total_revenue,
        },
        "mode": APP_MODE,
        "sns_configured": bool(APP_MODE == "aws" and SNS_TOPIC_ARN),
        "notifications": notifications,
    })


@app.route("/api/admin/bookings", methods=["GET"])
@admin_required_api
def api_admin_bookings(_user: dict[str, Any]):
    dest_map = {d["destination_id"]: d for d in db_list_destinations()}
    pkg_map = {p["package_id"]: p for p in db_list_packages()}
    bookings = [enrich_booking(b, pkg_map, dest_map) for b in db_list_bookings()]
    return jsonify({"bookings": bookings})


@app.route("/api/admin/bookings/<booking_id>", methods=["PUT"])
@admin_required_api
def api_admin_update_booking(_user: dict[str, Any], booking_id: str):
    booking = db_get_booking(booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404
    payload = request.get_json(silent=True) or {}
    new_status = str(payload.get("booking_status", "")).strip()
    if new_status not in ALLOWED_BOOKING_STATUSES:
        return jsonify({"error": f"Status must be one of: {', '.join(sorted(ALLOWED_BOOKING_STATUSES))}."}), 400

    prev_status = booking.get("booking_status")
    booking["booking_status"] = new_status
    saved = db_save_booking(booking)

    if prev_status != "Cancelled" and new_status == "Cancelled":
        _release_booking_inventory(booking)

    notification = send_notification(
        event_type="booking_status_updated",
        subject=f"TravelGo Status Update: {booking_id}",
        message=f"Your booking {booking_id} status has been updated from {prev_status} to {new_status}.",
        booking_id=booking_id,
    )
    return jsonify({"booking": saved, "notification": notification})


# ---------------------------------------------------------------------------
# Advanced Features APIs (Coupons, Wishlist, Reviews, Itineraries, Alerts)
# ---------------------------------------------------------------------------

def _evaluate_coupon_local(code: str, subtotal: float) -> tuple[dict[str, Any] | None, float, str | None]:
    clean = code.strip().upper()
    if not clean:
        return None, 0.0, "Please enter a coupon code."
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with _data_lock:
        coupons = list(load_local_data().get("coupons", []))
    coupon = next((c for c in coupons if str(c.get("code", "")).upper() == clean), None)
    if not coupon:
        return None, 0.0, f'Coupon "{clean}" was not found.'
    if not coupon.get("active", True):
        return None, 0.0, f'Coupon "{clean}" is no longer active.'
    exp = str(coupon.get("expiry_date") or "")
    if exp and exp < today:
        return None, 0.0, f'Coupon "{clean}" expired on {exp}.'
    min_spend = float(coupon.get("min_spend", 0))
    if subtotal < min_spend:
        return None, 0.0, f'Minimum booking subtotal of ${min_spend:,.2f} required.'
    val = float(coupon.get("discount_value", 0))
    raw_disc = subtotal * (val / 100.0) if coupon.get("discount_type") == "percent" else val
    max_disc = float(coupon.get("max_discount", 0))
    disc = min(raw_disc, max_disc) if max_disc > 0 else raw_disc
    return coupon, round(min(disc, subtotal), 2), None


@app.route("/api/coupons", methods=["GET"])
def api_list_coupons():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with _data_lock:
        coupons = list(load_local_data().get("coupons", []))
    active = [c for c in coupons if c.get("active", True) and (not c.get("expiry_date") or str(c.get("expiry_date")) >= today)]
    return jsonify({"coupons": active})


@app.route("/api/coupons/validate", methods=["POST"])
def api_validate_coupon():
    payload = request.get_json(silent=True) or {}
    code = str(payload.get("code", "")).strip()
    subtotal = parse_positive_number(payload.get("subtotal"), min_val=0.01)
    if subtotal is None:
        return jsonify({"error": "Subtotal must be greater than zero."}), 400
    coupon, discount, err = _evaluate_coupon_local(code, subtotal)
    if err or not coupon:
        return jsonify({"error": err or "Invalid coupon code."}), 400
    return jsonify({"coupon": coupon, "discount_amount": discount, "final_total": round(subtotal - discount, 2)})


@app.route("/api/wishlist", methods=["GET"])
@login_required_api
def api_get_wishlist(user: dict[str, Any]):
    with _data_lock:
        data = load_local_data()
    ids = [w["destination_id"] for w in data.get("wishlists", []) if w.get("user_id") == user["user_id"]]
    dests = [d for d in db_list_destinations() if d["destination_id"] in ids]
    return jsonify({"destination_ids": ids, "destinations": dests})


@app.route("/api/wishlist/<destination_id>", methods=["POST"])
@login_required_api
def api_add_wishlist(user: dict[str, Any], destination_id: str):
    if not db_get_destination(destination_id):
        return jsonify({"error": "Destination not found."}), 404
    with _data_lock:
        data = load_local_data()
        wl = data.setdefault("wishlists", [])
        if not any(w.get("user_id") == user["user_id"] and w.get("destination_id") == destination_id for w in wl):
            wl.append({"user_id": user["user_id"], "destination_id": destination_id, "created_at": utc_now_iso()})
            save_local_data(data)
        ids = [w["destination_id"] for w in wl if w.get("user_id") == user["user_id"]]
    return jsonify({"destination_ids": ids}), 201


@app.route("/api/wishlist/<destination_id>", methods=["DELETE"])
@login_required_api
def api_remove_wishlist(user: dict[str, Any], destination_id: str):
    with _data_lock:
        data = load_local_data()
        wl = [w for w in data.get("wishlists", []) if not (w.get("user_id") == user["user_id"] and w.get("destination_id") == destination_id)]
        data["wishlists"] = wl
        save_local_data(data)
        ids = [w["destination_id"] for w in wl if w.get("user_id") == user["user_id"]]
    return jsonify({"destination_ids": ids})


@app.route("/api/destinations/<destination_id>/reviews", methods=["GET"])
def api_get_reviews(destination_id: str):
    with _data_lock:
        revs = [r for r in load_local_data().get("reviews", []) if r.get("destination_id") == destination_id]
    revs.sort(key=lambda r: r.get("created_at", ""), reverse=True)
    return jsonify({"reviews": revs})


@app.route("/api/reviews", methods=["POST"])
@login_required_api
def api_create_review(user: dict[str, Any]):
    payload = request.get_json(silent=True) or {}
    dest_id = str(payload.get("destination_id", "")).strip()
    rating = parse_positive_int(payload.get("rating"), min_val=1, max_val=5)
    comment = str(payload.get("comment", "")).strip()[:800]
    if rating is None or len(comment) < 5:
        return jsonify({"error": "Provide a 1-5 rating and a short review comment."}), 400
    if not db_get_destination(dest_id):
        return jsonify({"error": "Destination not found."}), 404
    rev = {
        "review_id": f"rev-{uuid.uuid4().hex[:10]}",
        "destination_id": dest_id,
        "user_id": user["user_id"],
        "user_name": user.get("name", "Traveller"),
        "rating": rating,
        "comment": comment,
        "created_at": utc_now_iso(),
    }
    with _data_lock:
        data = load_local_data()
        data.setdefault("reviews", []).insert(0, rev)
        save_local_data(data)
    return jsonify({"review": rev}), 201


@app.route("/api/reviews/<review_id>", methods=["DELETE"])
@login_required_api
def api_delete_review(user: dict[str, Any], review_id: str):
    with _data_lock:
        data = load_local_data()
        revs = data.get("reviews", [])
        target = next((r for r in revs if r.get("review_id") == review_id), None)
        if not target:
            return jsonify({"error": "Review not found."}), 404
        if target.get("user_id") != user["user_id"] and user.get("role") != "admin":
            return jsonify({"error": "Access denied."}), 403
        data["reviews"] = [r for r in revs if r.get("review_id") != review_id]
        save_local_data(data)
    return jsonify({"message": "Review deleted."})


@app.route("/api/itineraries", methods=["GET"])
@login_required_api
def api_get_itineraries(user: dict[str, Any]):
    with _data_lock:
        items = [it for it in load_local_data().get("itineraries", []) if it.get("user_id") == user["user_id"]]
    return jsonify({"itineraries": items})


@app.route("/api/itineraries", methods=["POST"])
@login_required_api
def api_create_itinerary(user: dict[str, Any]):
    payload = request.get_json(silent=True) or {}
    title = str(payload.get("title", "")).strip()[:120]
    if len(title) < 3:
        return jsonify({"error": "Title must be at least 3 characters."}), 400
    days = parse_positive_int(payload.get("days", 3), min_val=1, max_val=30) or 3
    now = utc_now_iso()
    it = {
        "itinerary_id": f"itn-{uuid.uuid4().hex[:10]}",
        "user_id": user["user_id"],
        "destination_id": str(payload.get("destination_id", "")).strip(),
        "title": title,
        "start_date": validate_date(payload.get("start_date")) or now[:10],
        "days": days,
        "items": [],
        "created_at": now,
        "updated_at": now,
    }
    with _data_lock:
        data = load_local_data()
        data.setdefault("itineraries", []).insert(0, it)
        save_local_data(data)
    return jsonify({"itinerary": it}), 201


@app.route("/api/admin/notifications", methods=["POST"])
@admin_required_api
def api_admin_broadcast(_user: dict[str, Any]):
    payload = request.get_json(silent=True) or {}
    event_type = "travel_reminder" if payload.get("event_type") == "travel_reminder" else "announcement"
    subject = str(payload.get("subject", "")).strip()[:120]
    message = str(payload.get("message", "")).strip()[:600]
    if len(subject) < 3 or len(message) < 5:
        return jsonify({"error": "Subject and message are required."}), 400
    note = send_notification(event_type=event_type, subject=subject, message=message, booking_id="BROADCAST")
    return jsonify({"notification": note}), 201


# ---------------------------------------------------------------------------
# Transport (Buses, Trains, Flights), Seat Selection & Hotels APIs
# ---------------------------------------------------------------------------

def _filter_transport(items: list[dict[str, Any]], args) -> list[dict[str, Any]]:
    origin = str(args.get("origin", "")).strip().lower()
    destination = str(args.get("destination", "")).strip().lower()
    travel_class = str(args.get("travel_class", "")).strip().lower()
    max_price = args.get("max_price")
    min_price = args.get("min_price")
    sort_by = str(args.get("sort", "price_asc")).strip().lower()

    out = list(items)
    if origin:
        out = [x for x in out if origin in str(x.get("origin", "")).lower() or origin in str(x.get("provider", "")).lower()]
    if destination:
        out = [x for x in out if destination in str(x.get("destination", "")).lower() or destination in str(x.get("provider", "")).lower()]
    if travel_class and travel_class != "all":
        out = [x for x in out if travel_class in str(x.get("travel_class", "")).lower()]
    if min_price not in (None, ""):
        lo = parse_positive_number(min_price, 0, 1_000_000)
        if lo is not None:
            out = [x for x in out if float(x.get("price", 0)) >= lo]
    if max_price not in (None, ""):
        hi = parse_positive_number(max_price, 0, 1_000_000)
        if hi is not None and hi > 0:
            out = [x for x in out if float(x.get("price", 0)) <= hi]

    if sort_by == "price_desc":
        out.sort(key=lambda x: float(x.get("price", 0)), reverse=True)
    elif sort_by == "departure_asc":
        out.sort(key=lambda x: str(x.get("departure_time", "")))
    elif sort_by == "duration_asc":
        out.sort(key=lambda x: int(x.get("duration_minutes", 9999)))
    elif sort_by == "rating_desc":
        out.sort(key=lambda x: float(x.get("rating", 0)), reverse=True)
    else:
        out.sort(key=lambda x: float(x.get("price", 0)))
    return out


def _filter_hotels(items: list[dict[str, Any]], args) -> list[dict[str, Any]]:
    q = str(args.get("q", "")).strip().lower()
    city = str(args.get("city", "")).strip().lower()
    room_type = str(args.get("room_type", "")).strip().lower()
    min_stars = args.get("min_stars")
    min_rating = args.get("min_rating")
    max_price = args.get("max_price")
    min_price = args.get("min_price")
    sort_by = str(args.get("sort", "rating_desc")).strip().lower()

    amenities_raw = args.getlist("amenities") if hasattr(args, "getlist") else []
    if len(amenities_raw) == 1 and "," in amenities_raw[0]:
        req_amenities = [a.strip().lower() for a in amenities_raw[0].split(",") if a.strip()]
    else:
        req_amenities = [str(a).strip().lower() for a in amenities_raw if str(a).strip()]

    out = list(items)
    if q:
        out = [
            h for h in out
            if q in str(h.get("name", "")).lower()
            or q in str(h.get("city", "")).lower()
            or q in str(h.get("country", "")).lower()
            or q in str(h.get("description", "")).lower()
        ]
    if city and city != "all":
        out = [h for h in out if str(h.get("city", "")).lower() == city]
    if min_stars not in (None, ""):
        ms = parse_positive_int(min_stars, 1, 5)
        if ms is not None:
            out = [h for h in out if int(h.get("stars", 0)) >= ms]
    if min_rating not in (None, ""):
        mr = parse_positive_number(min_rating, 0, 5)
        if mr is not None:
            out = [h for h in out if float(h.get("rating", 0)) >= mr]
    if min_price not in (None, ""):
        lo = parse_positive_number(min_price, 0, 100_000)
        if lo is not None:
            out = [h for h in out if float(h.get("price_per_night", 0)) >= lo]
    if max_price not in (None, ""):
        hi = parse_positive_number(max_price, 0, 100_000)
        if hi is not None and hi > 0:
            out = [h for h in out if float(h.get("price_per_night", 0)) <= hi]
    if room_type and room_type != "all":
        out = [
            h for h in out
            if any(room_type in str(r.get("name", "")).lower() for r in h.get("room_types", []))
        ]
    if req_amenities:
        out = [
            h for h in out
            if all(req in [str(a).lower() for a in h.get("amenities", [])] for req in req_amenities)
        ]

    if sort_by == "price_asc":
        out.sort(key=lambda h: float(h.get("price_per_night", 0)))
    elif sort_by == "price_desc":
        out.sort(key=lambda h: float(h.get("price_per_night", 0)), reverse=True)
    elif sort_by == "stars_desc":
        out.sort(key=lambda h: (int(h.get("stars", 0)), float(h.get("rating", 0))), reverse=True)
    else:
        out.sort(key=lambda h: float(h.get("rating", 0)), reverse=True)
    return out


@app.route("/api/transport", methods=["GET"])
def api_list_transport():
    mode = str(request.args.get("mode", "")).strip().lower() or None
    if mode and mode not in ALLOWED_TRANSPORT_MODES:
        return jsonify({"error": "Invalid transport mode. Use bus, train, or flight."}), 400
    items = _filter_transport(db_list_transport(mode=mode), request.args)
    return jsonify({"listings": items})


@app.route("/api/transport/<listing_id>", methods=["GET"])
def api_get_transport(listing_id: str):
    listing = db_get_transport(listing_id)
    if not listing:
        return jsonify({"error": "Transport listing not found."}), 404
    return jsonify({"listing": listing})


@app.route("/api/transport/bookings", methods=["POST"])
@login_required_api
def api_create_transport_booking(user: dict[str, Any]):
    payload = request.get_json(silent=True) or {}
    listing_id = str(payload.get("listing_id", "")).strip()
    travel_date = validate_date(payload.get("travel_date"))
    raw_seats = payload.get("seats") or []
    traveller_name = str(payload.get("traveller_name", user.get("name", ""))).strip()
    traveller_email = str(payload.get("traveller_email", user.get("email", ""))).strip().lower()
    traveller_phone = str(payload.get("traveller_phone", user.get("phone", ""))).strip()
    coupon_code = str(payload.get("coupon_code", "")).strip().upper()
    special_requests = str(payload.get("special_requests", "")).strip()[:500]

    listing = db_get_transport(listing_id)
    if not listing:
        return jsonify({"error": "Selected transport service was not found."}), 404
    if not travel_date:
        return jsonify({"error": "Please select a valid departure date (YYYY-MM-DD)."}), 400
    if not isinstance(raw_seats, list) or not (1 <= len(raw_seats) <= 8):
        return jsonify({"error": "Please select between 1 and 8 seats."}), 400
    if not traveller_name or not EMAIL_RE.match(traveller_email):
        return jsonify({"error": "Valid lead traveller name and email are required."}), 400

    valid_codes = set(compute_seat_codes(listing))
    requested_seats = sorted({str(s).strip().upper() for s in raw_seats if str(s).strip()})
    invalid = [s for s in requested_seats if s not in valid_codes]
    if invalid:
        return jsonify({"error": f"Invalid seat selection: {', '.join(invalid)}."}), 400
    already_booked = set(listing.get("booked_seats", []))
    conflicts = [s for s in requested_seats if s in already_booked]
    if conflicts:
        return jsonify({"error": f"Seat(s) already reserved: {', '.join(conflicts)}. Please pick different seats."}), 409

    unit_price = float(listing.get("price", 0))
    subtotal = round(unit_price * len(requested_seats), 2)
    discount = 0.0
    applied_coupon = ""
    if coupon_code:
        cpn, disc, err = _evaluate_coupon_local(coupon_code, subtotal)
        if err or not cpn:
            return jsonify({"error": err or "Invalid coupon code."}), 400
        discount = disc
        applied_coupon = cpn["code"]

    total_price = round(max(0.0, subtotal - discount), 2)
    mode = str(listing.get("mode", "flight")).lower()
    route_label = f"{listing.get('origin', '')} → {listing.get('destination', '')}"
    booking = {
        "booking_id": f"TRV-{uuid.uuid4().hex[:8].upper()}",
        "user_id": user["user_id"],
        "booking_type": mode,
        "listing_id": listing_id,
        "provider": listing.get("provider", ""),
        "service_code": listing.get("service_code", ""),
        "origin": listing.get("origin", ""),
        "destination": listing.get("destination", ""),
        "route_label": route_label,
        "departure_time": listing.get("departure_time", ""),
        "arrival_time": listing.get("arrival_time", ""),
        "duration_label": listing.get("duration_label", ""),
        "travel_class": listing.get("travel_class", ""),
        "package_title": f"{listing.get('provider', '')} {listing.get('service_code', '')} ({route_label})",
        "destination_name": route_label,
        "traveller_name": traveller_name,
        "traveller_email": traveller_email,
        "traveller_phone": traveller_phone,
        "travel_date": travel_date,
        "selected_seats": requested_seats,
        "number_of_travellers": len(requested_seats),
        "unit_price": unit_price,
        "subtotal": subtotal,
        "coupon_code": applied_coupon,
        "discount_amount": discount,
        "total_price": total_price,
        "special_requests": special_requests,
        "booking_status": "Confirmed",
        "created_at": utc_now_iso(),
    }

    listing["booked_seats"] = sorted(already_booked.union(requested_seats))
    db_save_transport(listing)
    saved = db_save_booking(booking)

    notification = send_notification(
        event_type="booking_confirmed",
        subject=f"TravelGo {mode.title()} Booking Confirmed: {saved['booking_id']}",
        message=(
            f"Hello {traveller_name}, your {mode} booking {saved['booking_id']} on {listing.get('provider')} "
            f"({route_label}) for {travel_date} is confirmed. Seats: {', '.join(requested_seats)}. "
            f"Total: ${total_price:,.2f}."
        ),
        booking_id=saved["booking_id"],
    )
    return jsonify({"booking": saved, "notification": notification}), 201


@app.route("/api/hotels", methods=["GET"])
def api_list_hotels():
    items = _filter_hotels(db_list_hotels(), request.args)
    return jsonify({"hotels": items})


@app.route("/api/hotels/<hotel_id>", methods=["GET"])
def api_get_hotel(hotel_id: str):
    hotel = db_get_hotel(hotel_id)
    if not hotel:
        return jsonify({"error": "Hotel not found."}), 404
    return jsonify({"hotel": hotel})


@app.route("/api/hotels/bookings", methods=["POST"])
@login_required_api
def api_create_hotel_booking(user: dict[str, Any]):
    payload = request.get_json(silent=True) or {}
    hotel_id = str(payload.get("hotel_id", "")).strip()
    check_in = validate_date(payload.get("check_in"))
    check_out = validate_date(payload.get("check_out"))
    room_type_name = str(payload.get("room_type", "")).strip()
    rooms = parse_positive_int(payload.get("rooms", 1), 1, 10)
    guests = parse_positive_int(payload.get("guests", 2), 1, 20)
    traveller_name = str(payload.get("traveller_name", user.get("name", ""))).strip()
    traveller_email = str(payload.get("traveller_email", user.get("email", ""))).strip().lower()
    traveller_phone = str(payload.get("traveller_phone", user.get("phone", ""))).strip()
    coupon_code = str(payload.get("coupon_code", "")).strip().upper()
    special_requests = str(payload.get("special_requests", "")).strip()[:500]

    hotel = db_get_hotel(hotel_id)
    if not hotel:
        return jsonify({"error": "Selected hotel was not found."}), 404
    if not check_in or not check_out:
        return jsonify({"error": "Valid check-in and check-out dates (YYYY-MM-DD) are required."}), 400
    d_in = datetime.strptime(check_in, "%Y-%m-%d")
    d_out = datetime.strptime(check_out, "%Y-%m-%d")
    nights = (d_out - d_in).days
    if nights < 1 or nights > 60:
        return jsonify({"error": "Check-out date must be after check-in (1 to 60 nights)."}), 400
    if rooms is None or guests is None:
        return jsonify({"error": "Invalid room or guest count."}), 400
    if not traveller_name or not EMAIL_RE.match(traveller_email):
        return jsonify({"error": "Valid lead guest name and email are required."}), 400

    available_rooms = int(hotel.get("available_rooms", 0))
    if rooms > available_rooms:
        return jsonify({"error": f"Only {available_rooms} room(s) available at this hotel."}), 409

    room_match = next(
        (r for r in hotel.get("room_types", []) if str(r.get("name", "")).lower() == room_type_name.lower()),
        None,
    )
    if not room_match:
        room_list = hotel.get("room_types", [])
        if room_list:
            return jsonify({"error": "Please select a valid room type."}), 400
        nightly_rate = float(hotel.get("price_per_night", 0))
        chosen_room = "Standard Room"
    else:
        nightly_rate = float(room_match.get("price", hotel.get("price_per_night", 0)))
        chosen_room = room_match["name"]

    subtotal = round(nightly_rate * nights * rooms, 2)
    discount = 0.0
    applied_coupon = ""
    if coupon_code:
        cpn, disc, err = _evaluate_coupon_local(coupon_code, subtotal)
        if err or not cpn:
            return jsonify({"error": err or "Invalid coupon code."}), 400
        discount = disc
        applied_coupon = cpn["code"]

    total_price = round(max(0.0, subtotal - discount), 2)
    booking = {
        "booking_id": f"TRV-{uuid.uuid4().hex[:8].upper()}",
        "user_id": user["user_id"],
        "booking_type": "hotel",
        "hotel_id": hotel_id,
        "hotel_name": hotel.get("name", ""),
        "hotel_city": f"{hotel.get('city', '')}, {hotel.get('country', '')}".strip(", "),
        "hotel_image": hotel.get("image", "/static/images/santorini.jpg"),
        "room_type": chosen_room,
        "check_in": check_in,
        "check_out": check_out,
        "nights": nights,
        "rooms": rooms,
        "travel_date": check_in,
        "number_of_travellers": guests,
        "package_title": f"{hotel.get('name', 'Hotel')} — {chosen_room}",
        "destination_name": f"{hotel.get('city', '')}, {hotel.get('country', '')}".strip(", "),
        "traveller_name": traveller_name,
        "traveller_email": traveller_email,
        "traveller_phone": traveller_phone,
        "unit_price": nightly_rate,
        "subtotal": subtotal,
        "coupon_code": applied_coupon,
        "discount_amount": discount,
        "total_price": total_price,
        "special_requests": special_requests,
        "booking_status": "Confirmed",
        "created_at": utc_now_iso(),
    }

    hotel["available_rooms"] = available_rooms - rooms
    db_save_hotel(hotel)
    saved = db_save_booking(booking)

    notification = send_notification(
        event_type="booking_confirmed",
        subject=f"TravelGo Hotel Booking Confirmed: {saved['booking_id']}",
        message=(
            f"Hello {traveller_name}, your stay at {hotel.get('name')} ({chosen_room}) "
            f"from {check_in} to {check_out} ({nights} night(s), {rooms} room(s)) is confirmed. "
            f"Total: ${total_price:,.2f}."
        ),
        booking_id=saved["booking_id"],
    )
    return jsonify({"booking": saved, "notification": notification}), 201


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG", "0") == "1"
    print(f"TravelGo starting in {APP_MODE.upper()} mode on http://127.0.0.1:{port}")
    app.run(host="0.0.0.0", port=port, debug=debug)
