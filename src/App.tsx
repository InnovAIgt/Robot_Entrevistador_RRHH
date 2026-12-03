import { NavLink, Route, Routes } from "react-router-dom";
import { AdminPage } from "./pages/AdminPage";
import { InterviewPage } from "./pages/InterviewPage";

export function App() {
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span>RED</span>
          INTELFON
          <small>El Salvador · Guatemala</small>
        </NavLink>
        <nav>
          <NavLink to="/" end>
            Entrevista
          </NavLink>
          <NavLink to="/admin">Panel RRHH</NavLink>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<InterviewPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<InterviewPage />} />
      </Routes>
    </div>
  );
}
