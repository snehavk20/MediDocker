# MediDocker

### An AI-Enabled Healthcare Intelligence Ecosystem Integrating Clinical Decision Support, Predictive Analytics, and Emergency Response

MediDocker is a web-based healthcare platform designed to help users securely manage and access their medical information in one place.

## Features

* User authentication and profile management
* Centralized healthcare dashboard
* Appointment scheduling and reminders
* Doctor and visit information management
* Medical expense tracking
* Prescription simplification using OCR and Gemini
* Medical report analysis and health score
* AI chatbot for basic healthcare guidance and specialist suggestions
* Emergency QR code with essential medical information
* Emergency contact access
* Secure handling of personal and medical information

## AI Features

### Prescription Simplification

Prescription images are processed using PaddleOCR to extract text. The extracted information is then processed using Google Gemini to provide simplified prescription details.

### Medical Report Analysis

Medical reports are analyzed by extracting important parameters and assigning predefined weights to calculate an overall health score.

### AI Healthcare Chatbot

The chatbot uses Gemini to provide basic healthcare guidance and suggest relevant specialists based on user-described symptoms. It is not intended for medical diagnosis.

## Tech Stack

**Frontend:** React.js, HTML, CSS, JavaScript

**Backend:** Node.js, Express.js, REST APIs

**AI & ML:** Google Gemini, PaddleOCR, BioBERT

**Other:** QR Code Generation, Authentication, Password Hashing, Git & GitHub

## Project Objective

The objective of MediDocker is to provide a centralized platform for organizing medical records and making healthcare information easier to access and understand.

## Disclaimer

MediDocker is an academic project developed for healthcare information management and basic AI-based guidance. It is not a replacement for professional medical advice.
