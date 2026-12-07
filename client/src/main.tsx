import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, useLocation } from "react-router";
import { AnimatePresence, MotionConfig } from "motion/react";
import "./index.css";
import { ThemeProvider } from "./theme";
import { AuthProvider } from "./auth";
import { PageTransition } from "./components/motion";
import Landing from "./pages/Landing";
import Admin from "./pages/Admin";
import ThemePreview from "./pages/ThemePreview";
import Room from "./pages/Room";
import Matches from "./pages/Matches";
import Chat from "./pages/Chat";
import Profile from "./pages/Profile";
import { Privacy, Terms } from "./pages/Legal";

const page = (el: React.ReactNode) => <PageTransition>{el}</PageTransition>;

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={page(<Landing />)} />
        <Route path="/admin" element={page(<Admin />)} />
        <Route path="/theme-preview/:id" element={page(<ThemePreview />)} />
        <Route path="/room" element={page(<Room />)} />
        <Route path="/matches" element={page(<Matches />)} />
        <Route path="/chat/:id" element={page(<Chat />)} />
        <Route path="/profile" element={page(<Profile />)} />
        <Route path="/privacy" element={page(<Privacy />)} />
        <Route path="/terms" element={page(<Terms />)} />
      </Routes>
    </AnimatePresence>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Visitors who ask their device for less motion get fades instead of movement. */}
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AnimatedRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  </StrictMode>,
);
