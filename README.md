# UPI Tab

A React Native app for tracking running bills at small Indian vendors who accept UPI payments.

## The Problem

At small dhabas, juice stalls, and street vendors, you order in multiple rounds across a single visit. By the time you're at the QR code to pay, you've lost track of the total. The vendor has no billing system. You're doing mental math while people wait behind you.

## The Solution

UPI Tab lets you:

- Add items and amounts as you order throughout your visit
- See a live running total at all times
- Scan the merchant's UPI QR code when ready to pay
- Hit Pay — the correct total is pre-filled in PhonePe, GPay, or Paytm automatically

## Split Mode

For group outings, enable Split Mode to:

- Add everyone's names at the table
- Assign each item to specific people or mark it as shared
- Shared items are divided equally automatically
- Each person gets their own breakdown and Pay button with their exact share

## Tech Stack

- React Native (Expo)
- expo-camera for QR scanning
- UPI deep-link protocol for payment redirection
- No backend required — fully client-side

## How to Run

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go on your phone.

## Screenshots

Coming soon.
