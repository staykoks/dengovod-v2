# 💰 Dengovod — Personal Finance Manager

Welcome to **Dengovod**! This is a fully functional, production-ready web application designed to help you track your income, expenses, and budget. 

This project demonstrates a full-stack architecture using **React** (Frontend), **Python Flask** (Backend), and **PostgreSQL** (Database), all containerized with **Docker**.

---

## 📋 Prerequisites

Before you begin, you need to have **Docker** installed on your computer. Docker allows this application to run in its own self-contained environment without messing up your computer's settings.

1. **Download Docker Desktop**: [https://www.docker.com/products/docker-desktop/](https://www.docker.com/products/docker-desktop/)
2. **Install and Start Docker**: Follow the installer instructions for your operating system (Windows, Mac, or Linux). Ensure Docker is running (you should see the whale icon in your system tray).

---

## 🚀 Quick Start Guide

Follow these steps to get the app running in less than 5 minutes.

### Step 1: Prepare the Project
If you have downloaded this project as a ZIP file, extract it to a folder.
Open your **Terminal** (Mac/Linux) or **Command Prompt / PowerShell** (Windows) and navigate to the project folder:

```bash
cd path/to/dengovod
```

### Step 2: Start the Application
Run the following command to build and start all parts of the application (Frontend, Backend, and Database):

```bash
docker-compose up --build
```

**What is happening?**
- Docker is downloading the necessary software (Python, Node.js, PostgreSQL).
- It is setting up the Database.
- It is starting the Backend API server.
- It is building the Frontend website.
- *Note: The first time you run this, it may take a few minutes to download everything.*

### Step 3: Access the App
Once you see logs appearing in your terminal and it stops moving rapidly, the app is ready.

1. Open your web browser (Chrome, Firefox, Safari).
2. Go to: **[http://localhost](http://localhost)**

### Step 4: Create an Account
Since this is a fresh database, there are no users yet.
1. Click **"Register"** on the login screen.
2. Enter a Name, Email, and Password.
3. Click Register. You will be logged in automatically!

---

## 🎮 How to Use the App

### 1. Dashboard
The home screen shows your financial health at a glance:
- **Total Balance**: Income minus Expenses.
- **Charts**: Visual breakdown of your spending over the last 6 months.
- **Recent Activity**: The last 5 transactions you made.

### 2. Transactions
Click "Transactions" in the sidebar to manage money:
- **Add**: Click the **"+ Add New"** button. Select "Income" (money in) or "Expense" (money out), enter the amount, category (e.g., Food, Rent), and date.
- **Delete**: Click the trash icon next to a transaction to remove it.

### 3. Analytics
Click "Analytics" to see detailed reports (Coming soon feature in UI, backend ready).

---

## 🛠️ Tech Stack (For Developers)

If you are learning to code, here is how the app is built:

| Component | Technology | Description |
|-----------|------------|-------------|
| **Frontend** | React 18 + Vite | The user interface you see in the browser. Uses **TailwindCSS** for styling and **Zustand** for state management. |
| **Backend** | Python Flask | The server logic. It handles API requests, calculations, and security (JWT Auth). |
| **Database** | PostgreSQL | Stores all user data, transactions, and settings securely. |
| **Server** | Nginx | A web server that directs traffic to the frontend or backend as needed. |
| **Container** | Docker | Packages everything together so it runs identically on any machine. |

---

## ⚙️ Managing the Application

### Stopping the App
To stop the application, go to the terminal where it is running and press:
`Ctrl + C`

To remove the containers (clean up), run:
```bash
docker-compose down
```

### Resetting the Database
If you want to delete all data and start fresh:
```bash
docker-compose down -v
```
*(The `-v` flag tells Docker to delete the "volumes" where data is stored).*

### Accessing the Database Directly
If you want to run SQL queries directly against the database:
1. Ensure the app is running.
2. Open a **new** terminal window.
3. Run:
```bash
docker-compose exec db psql -U user -d financedb
```
4. You can now run SQL commands like `SELECT * FROM user;`. Type `\q` to exit.

---

## 🔧 Troubleshooting

**1. "Port is already allocated" Error**
If you see an error saying Port 80 or 5000 is in use:
- Make sure you don't have another web server (like Apache or IIS) running.
- You can change the ports in `docker-compose.yml`. For example, change `"80:80"` to `"8080:80"` to run the app on port 8080.

**2. Database Connection Error**
If the backend says it cannot connect to the DB on startup:
- Wait 10 seconds. The script includes a retry mechanism, but sometimes the database takes longer to wake up than the app. The app will restart automatically and try again.

---

## 📂 Project Structure

```
/dengovod
├── docker-compose.yml   # The master instruction file for Docker
├── README.md            # This file
├── /backend             # Python Flask Code
│   ├── app.py           # Main entry point
│   ├── models.py        # Database tables definitions
│   ├── routes/          # API endpoints (Auth, Transactions)
│   └── entrypoint.sh    # Script that runs when container starts
├── /frontend            # React Code
│   ├── src/
│   │   ├── components/  # Reusable UI parts (Layout, Charts)
│   │   ├── pages/       # Full pages (Login, Dashboard)
│   │   └── api/         # Code that talks to the backend
│   └── vite.config.ts   # Build settings
└── /nginx               # Web Server Config
```