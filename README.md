# Safe Browser — Smart Content Filtering & Monitoring API

Safe Browser is a cloud-powered content filtering and monitoring system designed to block access to inappropriate or unwanted websites while providing real-time analytics and administrative control.

Built using Node.js, Express, MongoDB Atlas, and a Chrome Extension, Safe Browser enables dynamic keyword-based filtering and tracks blocked access attempts through a secure backend API.

# Key Features
🔒 Intelligent Website Blocking

Blocks websites based on customizable keywords

Dynamically updates blocked keywords from the admin panel

Integrates directly with a browser extension

# Activity Monitoring & Analytics

Records every blocked access attempt

Stores URL and timestamp in MongoDB

Provides statistics via API endpoints

Enables real-time tracking of filtering effectiveness

# Admin Management Dashboard

Add new blocked keywords

Remove existing keywords

View active filtering rules

Manage system behavior locally or via cloud deployment

☁️ Cloud Deployment Ready

Hosted on Render for 24/7 availability

Connected securely to MongoDB Atlas

Environment-variable secured configuration

# How It Works

The browser extension monitors outgoing requests.

If a URL matches a blocked keyword:

The request is cancelled.

The event is logged via the backend API.

The API stores the attempt in MongoDB.

Administrators can review statistics and manage filters.

# Technology Stack

Backend: Node.js + Express

Database: MongoDB Atlas

ORM: Mongoose

Frontend Admin Panel: Vanilla HTML + JavaScript

Extension: Chrome Manifest V3

Deployment: Render

🎯 Use Cases

Personal productivity enforcement

Parental control systems

Educational institution filtering

Cybersecurity learning project

Full-stack portfolio demonstration

# Ethical Use Notice

Safe Browser is designed for:

Personal use

Parental control

Educational or organizational filtering

Systems and cybersecurity research

It is not intended for unauthorized surveillance or misuse
