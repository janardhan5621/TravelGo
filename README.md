# TravelGo — Cloud-Based Travel Booking System

## 1. Project Overview
TravelGo is a responsive, cloud-based travel booking platform supporting destination discovery, package search and filtering, live price calculation, customer bookings, cancellation management, and an administrative dashboard. It supports **Local Demo Mode** (`instance/demo_data.json`) and **AWS Mode** (**Amazon DynamoDB** + **Amazon SNS** via Boto3 and EC2 IAM Instance Profiles).

## 2. Problem Statement
Travellers need a single, dependable interface to compare curated travel packages, reserve seats with transparent pricing, and track reservation updates, while administrators require real-time control over destinations, inventory, and booking statuses without hardcoding cloud credentials.

## 3. Main Features
- **User Module:** Registration, login/logout, scrypt password hashing, profile management, booking history.
- **Destination Module:** Curated destination showcase, seasonal notes, highlights, estimated budgets, full details.
- **Travel Package Module:** Package descriptions, fixed per-guest pricing, duration, inclusions, live seat counts.
- **Search Module:** Filter by destination, keyword, preferred travel date, maximum budget, traveller count, and sort order.
- **Booking Module:** Lead traveller details, dynamic client + authoritative server-side price calculation, atomic seat decrement/restore, instant confirmation receipt, cancellation.
- **Admin Module:** Revenue statistics, Recharts revenue chart (live preview), full CRUD for destinations & packages, quick price/availability adjustments, booking status updates.
- **Notification Module:** Amazon SNS publishing in `APP_MODE=aws`, local simulation queue in `APP_MODE=local`.

## 4. Technology Stack
- **Backend (Deployable AWS target):** Python 3.11+, Flask, Boto3, Werkzeug (`app.py`)
- **Frontend (Flask Jinja2):** HTML5, CSS3, JavaScript (`templates/`, `static/`)
- **Live Interactive Preview (Port 3000):** React 19, Vite, Tailwind CSS v4, Express (`server.ts`, `src/`)
- **Cloud Database:** Amazon DynamoDB
- **Cloud Hosting:** Amazon EC2 (Gunicorn + systemd + Nginx)
- **Access Management:** AWS IAM Roles & EC2 Instance Profiles
- **Notifications:** Amazon SNS
- **Local Demo Storage:** `instance/demo_data.json`

## 5. Folder Structure
```text
TravelGo/
├── app.py                     # Complete single-file Flask + Boto3 backend
├── requirements.txt           # Python dependencies
├── .env.example               # Non-secret environment variable template
├── README.md
├── instance/
│   └── demo_data.json         # Persistent local demo storage
├── templates/                 # Flask Jinja2 templates (11 pages)
├── static/
│   ├── css/style.css
│   ├── js/script.js
│   └── images/                # Local travel destination photography
├── deployment/
│   ├── iam_policy.json        # Least-privilege IAM policy
│   └── ec2_deployment.md      # EC2, DynamoDB, SNS & Gunicorn setup
├── server.ts                  # Express preview backend (port 3000)
└── src/                       # React live preview UI
```

## 6. Architecture
- In **Local Demo Mode**, requests read and atomically write `instance/demo_data.json` with zero AWS credentials required. Notifications are stored locally as `local-simulation` events.
- In **AWS Mode**, `app.py` connects to DynamoDB tables and SNS using Boto3's default credential provider chain (attached EC2 IAM role). Local demo data is never mixed with AWS data.

## 7. DynamoDB Table Design
| Table | Partition Key | Global Secondary Index | Key Attributes |
|-------|---------------|------------------------|----------------|
| `TravelGo-Users` | `user_id` (S) | `email-index` (`email`) | `name`, `email`, `password_hash`, `phone`, `role`, `created_at` |
| `TravelGo-Destinations` | `destination_id` (S) | — | `name`, `country`, `region`, `description`, `image`, `highlights`, `estimated_budget`, `created_at` |
| `TravelGo-TravelPackages` | `package_id` (S) | `destination-index` (`destination_id`) | `title`, `description`, `price`, `duration`, `availability`, `inclusions`, `created_at` |
| `TravelGo-Bookings` | `booking_id` (S) | `user-index` (`user_id`) | `package_id`, `destination_id`, `travel_date`, `number_of_travellers`, `total_price`, `booking_status`, `created_at` |

## 8. IAM Role & Permissions
Attach `deployment/iam_policy.json` (with `ACCOUNT_ID` and region updated) to an EC2 IAM Role. Never hardcode AWS access keys or secret keys.

## 9. SNS Topic Configuration
Create topic `TravelGo-Notifications`, subscribe your operations/notification endpoint, and set `SNS_TOPIC_ARN` in `.env` when `APP_MODE=aws`.

## 10. Local Python Setup (Flask)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```
Open `http://127.0.0.1:5000`.

## 11. Environment Variables
See `.env.example`: `APP_MODE`, `FLASK_SECRET_KEY`, `ADMIN_SETUP_CODE`, `AWS_REGION`, `USERS_TABLE`, `DESTINATIONS_TABLE`, `PACKAGES_TABLE`, `BOOKINGS_TABLE`, `SNS_TOPIC_ARN`.

## 12. Security Notes
- Passwords hashed with `scrypt` (`werkzeug.security` in Flask; Node `crypto.scryptSync` in Express).
- Server computes authoritative booking totals from package prices.
- Non-admin users can only read, update, or cancel their own bookings.
- Admin access is bootstrapped once via the inline **Admin Setup** form when `ADMIN_SETUP_CODE` is unset and no admin exists, or gated by `ADMIN_SETUP_CODE`.
