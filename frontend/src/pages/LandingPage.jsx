import { ArrowUpRight, AudioLines, BookOpen, Hand, History, Info, ScanLine, ShieldCheck, Sparkles } from "lucide-react";

export default function LandingPage({ open, health }) {
  return <div className="page-content landing-content">
    <section className="landing-hero">
      <div className="landing-hero-copy">
        <span className="landing-pill"><Sparkles size={14} /> CAMERA-POWERED LEARNING</span>
        <h1>Find a new way<br />to <em>understand.</em></h1>
        <p>Practice ASL fingerspelling with a thoughtful, real-time handshape learning workspace. Built to make communication practice more accessible—one letter at a time.</p>
        <div className="landing-actions"><button className="btn btn-primary" onClick={() => open("recognition")}><ScanLine size={17} />Try live recognition</button><button className="btn btn-outline" onClick={() => open("learning")}><BookOpen size={16} />Explore the alphabet</button></div>
        <div className="landing-trust"><span><ShieldCheck size={15} />Private by design</span><i /><span>ASL alphabet focus</span><i /><span>{health?.model_ready ? "Your model is ready" : "Bring your own trained model"}</span></div>
      </div>
      <div className="landing-illustration" aria-hidden="true"><div className="landing-orbit orbit-a" /><div className="landing-orbit orbit-b" /><div className="landing-orbit orbit-c" /><div className="landing-core"><Hand size={67} strokeWidth={1.3} /></div><div className="landing-float lf-one">A</div><div className="landing-float lf-two"><AudioLines size={17} /></div><div className="landing-float lf-three">Hi</div><div className="landing-float lf-four"><ScanLine size={17} /></div><div className="landing-caption">YOUR CAMERA. YOUR PACE. YOUR PRACTICE.</div></div>
    </section>
    <div className="landing-section-head"><div><div className="eyebrow">A SIMPLE PLACE TO START</div><h2>Built for learning, not overpromising.</h2><p>Real tools for practicing individual alphabet handshapes. No simulated predictions.</p></div><button className="text-button" onClick={() => open("about")}>How it works <ArrowUpRight size={15} /></button></div>
    <div className="landing-feature-grid">
      <button className="landing-feature" onClick={() => open("recognition")}><span className="feature-icon purple-soft"><ScanLine size={20} /></span><span className="feature-content"><strong>Live handshape practice</strong><small>Use your webcam and see only supported, model-backed results.</small></span><ArrowUpRight size={17} /></button>
      <button className="landing-feature" onClick={() => open("learning")}><span className="feature-icon cyan-soft"><BookOpen size={20} /></span><span className="feature-content"><strong>Explore A–Z</strong><small>Browse classes, find verified reference material, and learn what is supported.</small></span><ArrowUpRight size={17} /></button>
      <button className="landing-feature" onClick={() => open("history")}><span className="feature-icon blue-soft"><History size={20} /></span><span className="feature-content"><strong>Keep your phrases</strong><small>Build text, save translations locally, and revisit them any time.</small></span><ArrowUpRight size={17} /></button>
    </div>
    <div className="landing-disclaimer"><Info size={16} /><span><strong>Setting expectations matters.</strong> SignBridge AI focuses on ASL alphabet fingerspelling. It does not interpret full sign language, grammar, facial expression, or conversation.</span><button onClick={() => open("about")}>Read about the project <ArrowUpRight size={14} /></button></div>
  </div>;
}
