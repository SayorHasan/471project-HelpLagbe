
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";

function Login() {
  return <h1>Login Page — Coming Soon</h1>;
}

function Register() {
  return <h1>Registration Page — Coming Soon</h1>;
}

function NotFound() {
  return <h1>404 — Page Not Found</h1>;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
