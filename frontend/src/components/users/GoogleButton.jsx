import React from "react";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function GoogleButton({ onSuccess, errorMessage }) {
  if (!CLIENT_ID) return null;
  return (
    <GoogleOAuthProvider clientId={CLIENT_ID}>
      <span>OR</span>
      <GoogleLogin onSuccess={onSuccess} onError={() => alert(errorMessage)} />
    </GoogleOAuthProvider>
  );
}

export default GoogleButton;
