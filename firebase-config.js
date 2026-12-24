// Firebase console -> Project settings -> Your apps -> Web app -> "firebaseConfig" copy karke yahan paste karo
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCnYSA0nb2i3mG1kfo7me2Cm7luTSD5mTU",
  authDomain: "orderfood-5c63b.firebaseapp.com",
  projectId: "orderfood-5c63b",
  storageBucket: "orderfood-5c63b.firebasestorage.app",
  messagingSenderId: "449337697695",
  appId: "1:449337697695:web:ab264a6a1f20f99e6509aa",
  measurementId: "G-FN38JM7FFE"
};

// Trial khatam hone par cafe owners ko ye contact dikhega.
// phone me apna WhatsApp number daalo, jaise "+919876543210" (khaali chhodo to sirf text dikhega)
const ADMIN_CONTACT = {
  phone: "+918386825945",
  email: "jainritik0021@gmail.com",
  text: "To continue after the trial, contact OrderFood:"
};

// ================= PAYMENT / SUBSCRIPTION =================
// Fill upiId and payeeName. The QR on the subscription page is made from them.
// (Or put your own QR image in this folder and set qrImage: "pay-qr.png")
const PAYMENT = {
  price: 3499,
  plan: "OrderFood Yearly Subscription",
  upiId: "jainritik0021@okicici",          // e.g. "yourname@okhdfcbank"   <-- FILL THIS
  payeeName: "Ritik Jain",      // the name that appears in the UPI app, e.g. "Ritik Jain"   <-- FILL THIS
  qrImage: "/image/pay-qr.jpg",        // optional, e.g. "pay-qr.png"
  businessName: "OrderFood",
  businessAddress: "Jaipur, Rajasthan",    // optional, shown on the receipt
  gstin: "",              // optional, shown on the receipt only if you fill it
  taxNote: "",            // optional, e.g. "Inclusive of GST" (only if true for you)
  refundPolicy: "The subscription fee is for 1 year of access starting from the approval date. Once the subscription is approved, the fee is non-refundable, except where the law requires otherwise. If you face a problem with the service, please contact us within 7 days of payment and we will try to fix it."
};
