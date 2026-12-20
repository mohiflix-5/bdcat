import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyB9_TkFA8S_ueplv-YdijJsqL0_ubi42D4",
  authDomain: "bdcats-62f94.firebaseapp.com",
  projectId: "bdcats-62f94",
  storageBucket: "bdcats-62f94.firebasestorage.app",
  messagingSenderId: "287551461662",
  appId: "1:287551461662:web:5df441dbbdf0e4c8ad910f"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
