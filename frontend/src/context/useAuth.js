import { useContext } from "react";
import AuthContext from "./authContextInstance";

export const useAuth = () => {
  return useContext(AuthContext);
};
