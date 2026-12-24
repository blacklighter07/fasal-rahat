import Link from "next/link";

export default function NotFound() {
  return (
    <main className="login">
      <h1>यह प्रकरण नहीं मिला</h1>
      <p className="lead">हो सकता है नंबर गलत हो, या प्रकरण आपके हल्के का न हो।</p>
      <Link className="button" href="/">मेरे काम पर जाएँ</Link>
    </main>
  );
}
