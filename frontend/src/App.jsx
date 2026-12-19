import { Routes, Route } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import PublicRoute from './components/PublicRoute'
import Home from './pages/Home'
import About from './pages/About'
import Dashboard from './pages/Dashboard'
import UploadReport from './pages/UploadReport'
import ViewReport from './pages/ViewReport'
import Reports from './pages/Reports'
import AccessHistory from './pages/AccessHistory'
import Privacy from './pages/Privacy'
import ReviewFindings from './pages/ReviewFindings'
import Trends from './pages/Trends'
import VisitSheet from './pages/VisitSheet'
import Share from './pages/Share'
import Shared from './pages/Shared'
import EditReport from './pages/EditReport'
import Family from './pages/Family'
import Doctors from './pages/Doctors'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import VerifyEmail from './pages/VerifyEmail'
import Signup from './pages/Signup'
import CompleteProfile from './pages/CompleteProfile'
import UserProfile from './pages/UserProfile'

function App() {
  return (
    <Routes>

      <Route path="/" element={<Home />} />
      <Route path="/about" element={<About />} />
      <Route path="/login" element={
        <PublicRoute>
          <Login />
        </PublicRoute>
      } />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/signup" element={
        <PublicRoute>
          <Signup />
        </PublicRoute>
      } />
      <Route path="/complete-profile" element={
        <ProtectedRoute>
          <CompleteProfile />
        </ProtectedRoute>
      } />
      <Route path="/reports/:id/review" element={
        <ProtectedRoute>
          <ReviewFindings />
        </ProtectedRoute>
      } />
      <Route path="/trends" element={
        <ProtectedRoute>
          <Trends />
        </ProtectedRoute>
      } />
      <Route path="/visit" element={
        <ProtectedRoute>
          <VisitSheet />
        </ProtectedRoute>
      } />
      <Route path="/access-history" element={
        <ProtectedRoute>
          <AccessHistory />
        </ProtectedRoute>
      } />
      <Route path="/share" element={
        <ProtectedRoute>
          <Share />
        </ProtectedRoute>
      } />
      <Route path="/shared" element={<Shared />} />
      <Route path="/privacy" element={<Privacy />} />
      {/* Open without accepting the privacy notice, so people can always leave with their data. */}
      <Route path="/profile" element={
        <ProtectedRoute beforeConsent>
          <UserProfile />
        </ProtectedRoute>
      } />

      <Route path="/dashboard" element={
        <ProtectedRoute>
          <Dashboard />
        </ProtectedRoute>
      } />
      <Route path="/upload" element={
        <ProtectedRoute>
          <UploadReport />
        </ProtectedRoute>
      } />
      <Route path="/reports/:id" element={
        <ProtectedRoute>
          <ViewReport />
        </ProtectedRoute>
      } />
      <Route path="/reports/:id/edit" element={
        <ProtectedRoute>
          <EditReport />
        </ProtectedRoute>
      } />
      <Route path="/family" element={
        <ProtectedRoute>
          <Family />
        </ProtectedRoute>
      } />
      <Route path="/reports" element={
        <ProtectedRoute>
          <Reports />
        </ProtectedRoute>
      } />
      <Route path="/doctors" element={
        <ProtectedRoute>
          <Doctors />
        </ProtectedRoute>
      } />



    </Routes>
  )
}

export default App

