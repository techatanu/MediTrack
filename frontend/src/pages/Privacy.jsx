import { Link } from 'react-router-dom';
import './Privacy.css';

// Changing what people agree to? Change PRIVACY_VERSION in both constants/privacy.js files.
const Privacy = () => (
  <main className="privacy">
    <p><Link to="/">← MediTrack</Link></p>
    <h1>Privacy notice</h1>
    <p className="muted">Version 2026-12</p>
    <p>MediTrack keeps your and your family’s medical papers so you can find and show them. This page says what we keep, why, and how to take it back.</p>

    <h2>What we keep, and why</h2>
    <table>
      <thead><tr><th>What</th><th>Why</th></tr></thead>
      <tbody>
        <tr><td>Your name, email address and password (scrambled, so we can’t read it)</td><td>To let you log in, and to email you about your account</td></tr>
        <tr><td>The papers you upload, and the details, notes and tags you add</td><td>To store them, search them and show them to you. Our server reads the text inside PDFs so that search can find it, and looks for lab results and medicines for you to check</td></tr>
        <tr><td>Family profiles and health cards you fill in</td><td>To keep each person’s records apart, and for emergencies</td></tr>
        <tr><td>A history of logins, views, downloads and shares, with the time, the browser, and a scrambled form of the internet address</td><td>So you can see who opened your records, and to investigate misuse. Kept for about 13 months</td></tr>
      </tbody>
    </table>
    <p>We don’t sell your data, show ads, or use your records to train AI. No AI reads your records; our own server does this with fixed rules. If we add an AI feature, it will be off until you turn it on, after a separate notice.</p>

    <h2>Who else handles it</h2>
    <p>These companies run the service for us: Vercel (the website), Render (the server), MongoDB Atlas (the database), Cloudinary (the files) and Brevo (emails: your address, and the date of a follow-up if you want reminders, never what your records say). Their servers may be outside India.</p>
    <p>People you give a share link to can see the records you chose, until the link ends or you turn it off.</p>

    <h2>Children</h2>
    <p>Accounts are for adults. You may keep a child’s records if you are their parent or guardian. We ask you to confirm this, and store when you did.</p>

    <h2>Your choices</h2>
    <ul>
      <li><strong>See and correct:</strong> everything we keep is in the app, and you can edit it.</li>
      <li><strong>Take a copy:</strong> Account → Export your data.</li>
      <li><strong>Withdraw consent and delete everything:</strong> Account → Delete account. We can’t keep your records without your consent, so withdrawing it means deleting them. They are removed at once. Backup copies, if any exist, are overwritten within 30 days.</li>
      <li><strong>See who looked:</strong> Account → Access history.</li>
    </ul>

    <h2>If something goes wrong</h2>
    <p>If your data is ever exposed, we will email you in plain words: what happened, what it means for you and what to do. We will also tell the Data Protection Board of India.</p>
    <p>Questions or complaints: <a href="mailto:support@meditrack.app">support@meditrack.app</a>.</p>
  </main>
);

export default Privacy;
