# TravelGo — Amazon EC2 Deployment Guide

## 1. Prerequisites
- An AWS account with permissions to create DynamoDB tables, an SNS topic, an IAM role, and an EC2 instance.
- Replace `ACCOUNT_ID` and `us-east-1` with your actual AWS Account ID and target region.

## 2. Create DynamoDB Tables & Global Secondary Indexes

```bash
# 1. Users table with email-index GSI
aws dynamodb create-table \
  --table-name TravelGo-Users \
  --attribute-definitions AttributeName=user_id,AttributeType=S AttributeName=email,AttributeType=S \
  --key-schema AttributeName=user_id,KeyType=HASH \
  --global-secondary-indexes '[{"IndexName":"email-index","KeySchema":[{"AttributeName":"email","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}}]' \
  --billing-mode PAY_PER_REQUEST

# 2. Destinations table
aws dynamodb create-table \
  --table-name TravelGo-Destinations \
  --attribute-definitions AttributeName=destination_id,AttributeType=S \
  --key-schema AttributeName=destination_id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

# 3. TravelPackages table with destination-index GSI
aws dynamodb create-table \
  --table-name TravelGo-TravelPackages \
  --attribute-definitions AttributeName=package_id,AttributeType=S AttributeName=destination_id,AttributeType=S \
  --key-schema AttributeName=package_id,KeyType=HASH \
  --global-secondary-indexes '[{"IndexName":"destination-index","KeySchema":[{"AttributeName":"destination_id","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}}]' \
  --billing-mode PAY_PER_REQUEST

# 4. Bookings table with user-index GSI
aws dynamodb create-table \
  --table-name TravelGo-Bookings \
  --attribute-definitions AttributeName=booking_id,AttributeType=S AttributeName=user_id,AttributeType=S \
  --key-schema AttributeName=booking_id,KeyType=HASH \
  --global-secondary-indexes '[{"IndexName":"user-index","KeySchema":[{"AttributeName":"user_id","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}}]' \
  --billing-mode PAY_PER_REQUEST

# 5. Transport table (buses, trains, flights) with mode-index GSI
aws dynamodb create-table \
  --table-name TravelGo-Transport \
  --attribute-definitions AttributeName=listing_id,AttributeType=S AttributeName=mode,AttributeType=S \
  --key-schema AttributeName=listing_id,KeyType=HASH \
  --global-secondary-indexes '[{"IndexName":"mode-index","KeySchema":[{"AttributeName":"mode","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}}]' \
  --billing-mode PAY_PER_REQUEST

# 6. Hotels table
aws dynamodb create-table \
  --table-name TravelGo-Hotels \
  --attribute-definitions AttributeName=hotel_id,AttributeType=S \
  --key-schema AttributeName=hotel_id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST
```

## 3. Create SNS Topic & Subscription

```bash
aws sns create-topic --name TravelGo-Notifications
aws sns subscribe \
  --topic-arn arn:aws:sns:us-east-1:ACCOUNT_ID:TravelGo-Notifications \
  --protocol email \
  --notification-endpoint ops@yourdomain.com
```
Confirm the subscription from the email sent by AWS SNS.

## 4. Configure IAM Role & Instance Profile
1. Open **IAM -> Roles -> Create role**.
2. Choose **AWS service -> EC2**.
3. Attach a custom policy based on `deployment/iam_policy.json` (with `ACCOUNT_ID` and region replaced).
4. Name the role `TravelGo-EC2-Role` and attach it to your EC2 instance.
5. Do **not** store AWS access keys or secret keys on disk or in `.env`.

## 5. Security Group Rules
| Type | Protocol | Port | Source | Purpose |
|------|----------|------|--------|---------|
| SSH | TCP | 22 | Your IP only | Server administration |
| HTTP | TCP | 80 | 0.0.0.0/0 | Public web traffic (Nginx) |
| HTTPS | TCP | 443 | 0.0.0.0/0 | TLS web traffic |
| Custom TCP | TCP | 5000 | Optional (VPC only) | Direct Gunicorn check |

## 6. Provision EC2 (Amazon Linux 2023 or Ubuntu 22.04)

```bash
sudo apt update && sudo apt install -y python3 python3-venv python3-pip git nginx
git clone <your-repo-url> /opt/travelgo
cd /opt/travelgo
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

Create `/opt/travelgo/.env`:

```env
APP_MODE=aws
FLASK_SECRET_KEY=<generate-with-python3-secrets-token-hex-32>
ADMIN_SETUP_CODE=<strong-one-time-setup-passcode>
AWS_REGION=us-east-1
USERS_TABLE=TravelGo-Users
DESTINATIONS_TABLE=TravelGo-Destinations
PACKAGES_TABLE=TravelGo-TravelPackages
BOOKINGS_TABLE=TravelGo-Bookings
TRANSPORT_TABLE=TravelGo-Transport
HOTELS_TABLE=TravelGo-Hotels
SNS_TOPIC_ARN=arn:aws:sns:us-east-1:ACCOUNT_ID:TravelGo-Notifications
```

## 7. Run with Gunicorn & systemd

Create `/etc/systemd/system/travelgo.service`:

```ini
[Unit]
Description=TravelGo Flask Application
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/opt/travelgo
EnvironmentFile=/opt/travelgo/.env
ExecStart=/opt/travelgo/.venv/bin/gunicorn -w 3 -b 127.0.0.1:5000 app:app
Restart=always

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now travelgo
sudo systemctl status travelgo
```
