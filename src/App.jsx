import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from './Components';
import Layout from './Pages/Layout';
import Login from './Pages/Login';
import Home from './Pages/Home';
import WhatsAppCloudDashboard from './Pages/WhatsAppCloudDashboard';
import FlowBuilderPage from './Pages/FlowBuilderPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastContainer />
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route element={<Layout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/whatsapp-cloud" element={<WhatsAppCloudDashboard />} />
          <Route path="/flow-builder" element={<FlowBuilderPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
