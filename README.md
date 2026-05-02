# 📸 Scalable Image Upload Server

A production-ready image upload backend with **Node.js**, **AWS S3**, **NGINX round-robin load balancing**, and a **GitHub Actions CI pipeline** — no database required.

---

## Architecture

```
Client (curl / Postman)
        │
        ▼
  NGINX :80  (round-robin load balancer)
   ┌────┴─────┐
   ▼          ▼
:3001      :3002      ← Node.js instances
   └────┬─────┘
        ▼
     AWS S3
```

---

## Features

| Feature | Details |
|---|---|
| `POST /upload` | Accepts `multipart/form-data`, JPG/PNG only, max 2 MB |
| Unique filenames | UUID v4 + original extension |
| S3 upload | AWS SDK v3 (`@aws-sdk/client-s3`) |
| Load balancing | NGINX round-robin across 2+ instances |
| CI pipeline | GitHub Actions — lint + test + smoke test |
| Health check | `GET /health` returns instance info |

---

## Setup Steps

### 1. Prerequisites

- Node.js 18+
- NGINX installed (`sudo apt install nginx` / `brew install nginx`)
- An AWS account with an S3 bucket

### 2. Clone & install

```bash
git clone https://github.com/<you>/image-upload-server.git
cd image-upload-server
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
# Edit .env with your real AWS credentials and bucket name
```

Your `.env` should look like:

```env
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=us-east-1
S3_BUCKET_NAME=my-upload-bucket
```

### 4. AWS S3 bucket policy

Ensure your IAM user has at minimum:

```json
{
  "Effect": "Allow",
  "Action": ["s3:PutObject"],
  "Resource": "arn:aws:s3:::my-upload-bucket/*"
}
```

---

## Running Multiple Instances

Open **two terminals** and run:

```bash
# Terminal 1 — Instance 1 on port 3001
PORT=3001 INSTANCE_ID=instance-1 node src/server.js

# Terminal 2 — Instance 2 on port 3002
PORT=3002 INSTANCE_ID=instance-2 node src/server.js
```

Or use the npm shortcuts:

```bash
npm run start:3001   # instance 1
npm run start:3002   # instance 2
```

---

## NGINX Configuration

### Copy the config

```bash
sudo cp nginx/nginx.conf /etc/nginx/nginx.conf
sudo nginx -t          # validate
sudo nginx -s reload   # apply
```

### What it does

```nginx
upstream image_upload_backends {
    server localhost:3001;
    server localhost:3002;
}
```

NGINX listens on **port 80** and distributes incoming requests to the two backend instances using **round-robin** (the NGINX default). Each request goes to the next server in sequence, spreading load evenly.

You can verify distribution by watching the logs of each instance — you'll see alternating `[instance-1]` / `[instance-2]` log lines.

### NGINX logs

```bash
sudo tail -f /var/log/nginx/access.log
# Shows: client_ip → backend_ip:port [time] "request" status bytes
```

---

## GitHub Actions Explanation

**File:** `.github/workflows/ci.yml`

The pipeline triggers on every **push** and **pull_request** to any branch.

| Step | What it does |
|---|---|
| **Checkout** | Clones the repo |
| **Setup Node 20** | Installs Node.js with npm cache |
| **Install deps** | `npm ci` (clean, reproducible install) |
| **Lint** | ESLint checks `src/` and `tests/` |
| **Run tests** | Jest with mocked AWS SDK — no real credentials needed |
| **Smoke test** | Starts the server, hits `/health`, verifies it responds |

The workflow **fails** if any step exits non-zero, blocking merges until fixed.

---

## Sample Request / Response

### Upload an image

```bash
curl -X POST http://localhost/upload \
  -F "image=@/path/to/photo.jpg"
```

### Successful response

```json
{
  "url": "https://my-upload-bucket.s3.amazonaws.com/uploads/3f7a1c22-84b0-4e5d-9f2e-abc123def456.jpg"
}
```

### Error responses

| Scenario | Status | Body |
|---|---|---|
| No file | 400 | `{ "error": "No image file provided" }` |
| Wrong file type | 400 | `{ "error": "Only JPG and PNG images are allowed" }` |
| File > 2 MB | 413 | `{ "error": "File too large. Maximum size is 2MB." }` |
| S3 failure | 500 | `{ "error": "Upload failed", "details": "..." }` |

---

## Testing

### Run the test suite

```bash
npm test
```

Tests cover:
- Health endpoint
- Missing file → 400
- Wrong MIME type → 400
- Oversized file → 413
- Valid PNG upload → 200 + S3 URL
- Valid JPEG upload → 200 + S3 URL
- Unique keys per upload

### Verify load balancing

```bash
# Send 6 requests and watch the logs of each terminal instance
for i in {1..6}; do
  curl -s -X POST http://localhost/upload -F "image=@photo.jpg" | jq .url
done
```

You should see alternating `[instance-1]` and `[instance-2]` log entries.

---

## Bonus (Optional Enhancements)

| Feature | Notes |
|---|---|
| **Image resizing** | Add `sharp` package; resize buffer before `PutObjectCommand` |
| **Signed S3 URLs** | Use `@aws-sdk/s3-request-presigner` + `GetObjectCommand` |
| **Docker** | `docker-compose up` to run both instances + NGINX in containers |
| **EC2 deploy** | Copy project, install Node + NGINX, use `pm2` for process management |

---

## Project Structure

```
image-upload-server/
├── src/
│   └── server.js              # Express app + S3 upload logic
├── nginx/
│   └── nginx.conf             # NGINX load balancer config
├── tests/
│   └── server.test.js         # Jest tests (S3 mocked)
├── .github/
│   └── workflows/
│       └── ci.yml             # GitHub Actions pipeline
├── .env.example               # Environment variable template
├── .eslintrc.json             # ESLint rules
├── package.json
└── README.md
```
