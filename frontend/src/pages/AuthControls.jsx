import { ThemeToggle } from "../components/Preferences";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { LanguageSwitch, T } from "../Language";

export function AccountHeader() {
  return <header className="account-header">
    <Link to="/" className="auth-brand" aria-label="HelpLagbe home">
      <span className="auth-brand-mark">H</span>
      <span>Help<span>Lagbe</span></span>
    </Link>
    <ThemeToggle />
    <LanguageSwitch />
  </header>;
}

export function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return <div className="password-control">
    <input {...props} type={visible ? "text" : "password"} />
    <button type="button" aria-controls={props.id} onClick={() => setVisible(value => !value)}>
      <Icon size={18} aria-hidden="true"/>
      <span className="visually-hidden"><T>{visible ? "Hide password" : "Show password"}</T></span>
    </button>
  </div>;
}
