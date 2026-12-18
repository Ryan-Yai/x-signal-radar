import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { RadarPage } from "./ui/RadarPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RadarPage />} />
        <Route path="/topics/:topicId" element={<RadarPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
