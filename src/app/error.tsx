"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="login">
      <h1>पेज नहीं खुल पाया</h1>
      <p className="lead">आपका सहेजा हुआ काम सुरक्षित है। नेटवर्क देखकर दोबारा खोलें।</p>
      <button className="primary" onClick={reset}>दोबारा खोलें</button>
    </main>
  );
}
