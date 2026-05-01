# NetScan Intelligence 🛡️

A high-fidelity network scanning and tactical intelligence platform designed for deep reconnaissance and automated security analysis.

![NetScan Dashboard]

## 🚀 Overview

NetScan combines the power of **Nmap** with **Generative AI** to provide forensic-grade security reporting. It doesn't just find hosts; it analyzes them, identifies vulnerabilities (CVEs), geolocates public targets, and generates comprehensive tactical intelligence briefings.

## ✨ Key Features

- **Real-time Scanning**: Integration with the Nmap engine for Quick, Full, and Vulnerability-specific scans.
- **AI Intelligence Pipeline**: Automated security briefings powered by **Google Gemini Flash**, providing evidence-based reporting.
- **Vulnerability Enrichment**: Real-time CVE lookups and risk scoring for discovered services.
- **Cyberpunk UI**: A premium, dark-mode dashboard built with Next.js and TailwindCSS.
- **Geolocation**: Automatic mapping of public IP addresses to physical locations and organizations.
- **Scan Persistence**: Full history of scans, hosts, and ports stored in a SQLite database.

## 🛠️ Tech Stack

- **Backend**: Python 3.x, FastAPI, SQLAlchemy (SQLite), python-nmap, Google Generative AI.
- **Frontend**: Next.js 16 (App Router), TailwindCSS, React, React Markdown.
- **AI Engine**: Google Gemini (Flash 1.5).

## 📥 Installation

### Prerequisites

- **Nmap**: Must be installed on your system.
  - MacOS: `brew install nmap`
  - Linux: `sudo apt install nmap`
  - Windows: [Nmap Download](https://nmap.org/download.html)

### 1. Backend Setup

```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file in the `backend/` directory:
```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### 2. Frontend Setup

```bash
cd frontend
npm install
```

## 🚦 Getting Started

### Start the Backend
```bash
cd backend
source venv/bin/activate
uvicorn main:app --reload
```

### Start the Frontend
```bash
cd frontend
npm run dev
```

The application will be available at `http://localhost:3000`.

## 🛡️ Security Note

This tool is designed for authorized security testing and network administration. Ensure you have explicit permission before scanning any network or IP address that you do not own or manage.

## 📄 License

MIT License - See the project for details.
