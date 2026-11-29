/* Portfolio front end. React 18 (UMD) + htm for JSX-style templates, no build step. */
(function () {
  'use strict';

  const { useState, useEffect, useRef, useCallback } = React;
  const html = htm.bind(React.createElement);

  const NAV = [
    { id: 'home', label: 'Home' },
    { id: 'work', label: 'Work' },
    { id: 'about', label: 'About' },
    { id: 'journey', label: 'Journey' },
    { id: 'fit', label: 'Fit check' },
    { id: 'contact', label: 'Contact' },
  ];

  const SAMPLE_JOB = `Full-stack developer (React + Node.js)

We're a small product team building a customer support platform. You will own features end to end, from the React interface to the Node.js API and PostgreSQL database.

Requirements:
- 3+ years with React and TypeScript
- Solid Node.js and REST API experience
- PostgreSQL or similar relational database
- Experience integrating LLM APIs into a product
- Comfortable with Docker and CI pipelines
- Nice to have: Kubernetes, AWS`;

  /* -------------------------------------------------------------- helpers */

  const prefersReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const firstName = (name) => String(name || '').split(' ')[0];

  async function postJson(url, body) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (e) {
      throw new Error('Could not reach the server. Check your connection and try again.');
    }
    let data = {};
    try {
      data = await res.json();
    } catch (e) {
      /* non-JSON error body */
    }
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }

  // Reads the server's event stream and calls onToken for each piece of text.
  async function streamChat(messages, onToken, signal) {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
      signal,
    });
    if (!res.ok || !res.body) {
      let message = 'The assistant is unavailable right now. Please try again.';
      try {
        const data = await res.json();
        if (data.error) message = data.error;
      } catch (e) {
        /* keep default */
      }
      throw new Error(message);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        let event = 'message';
        let data = '';
        frame.split('\n').forEach((line) => {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        });
        if (!data) continue;
        let payload;
        try {
          payload = JSON.parse(data);
        } catch (e) {
          continue;
        }
        if (event === 'token') onToken(payload.text || '');
        else if (event === 'error') throw new Error(payload.message || 'The assistant hit a problem.');
      }
    }
  }

  /* --------------------------------------------------------------- icons */

  const svgProps = {
    viewBox: '0 0 24 24',
    width: 20,
    height: 20,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };
  const Chevron = () => html`<svg ...${svgProps}><path d="m6 9 6 6 6-6" /></svg>`;
  const Send = () => html`<svg ...${svgProps}><path d="M5 12h14M13 6l6 6-6 6" /></svg>`;
  const Sun = () => html`<svg ...${svgProps}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>`;
  const Moon = () => html`<svg ...${svgProps}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></svg>`;

  /* ------------------------------------------------- light text rendering */

  // Turns **bold**, `code` and [label](url) into React elements. Never uses innerHTML.
  function inline(text, keyBase) {
    const out = [];
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
    let last = 0;
    let m;
    let i = 0;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      const tok = m[0];
      const key = `${keyBase}-${i++}`;
      if (tok.startsWith('**')) out.push(html`<strong key=${key}>${tok.slice(2, -2)}</strong>`);
      else if (tok.startsWith('`')) out.push(html`<code key=${key}>${tok.slice(1, -1)}</code>`);
      else {
        const parts = tok.match(/^\[([^\]]+)\]\((.+)\)$/);
        out.push(html`<a key=${key} href=${parts[2]} target="_blank" rel="noopener noreferrer">${parts[1]}</a>`);
      }
      last = m.index + tok.length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  function Rich({ text }) {
    const nodes = [];
    let list = null;
    text.split('\n').forEach((line, i) => {
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      if (bullet) {
        if (!list) {
          list = [];
          nodes.push({ type: 'ul', items: list, key: i });
        }
        list.push(bullet[1]);
      } else if (line.trim()) {
        list = null;
        nodes.push({ type: 'p', text: line, key: i });
      } else {
        list = null;
      }
    });
    return html`<div className="rich">
      ${nodes.map((n) =>
        n.type === 'ul'
          ? html`<ul key=${n.key}>${n.items.map((t, j) => html`<li key=${j}>${inline(t, `${n.key}-${j}`)}</li>`)}</ul>`
          : html`<p key=${n.key}>${inline(n.text, String(n.key))}</p>`,
      )}
    </div>`;
  }

  /* --------------------------------------------------------------- header */

  /* ----------------------------------------------------- ambient effects */

  // Background aurora, scroll progress bar and a soft glow that follows the pointer.
  function Ambient() {
    const progress = useRef(null);
    const glow = useRef(null);

    useEffect(() => {
      const root = document.documentElement;
      let frame = 0;
      const onScroll = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const max = root.scrollHeight - window.innerHeight;
          const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
          if (progress.current) progress.current.style.setProperty('--p', p.toFixed(4));
        });
      };
      const fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      const onMove = (e) => {
        if (!glow.current) return;
        glow.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
        glow.current.classList.add('on');
      };
      const onLeave = () => glow.current && glow.current.classList.remove('on');

      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);
      onScroll();
      if (fine && !prefersReducedMotion()) {
        window.addEventListener('pointermove', onMove, { passive: true });
        document.addEventListener('pointerleave', onLeave);
      }
      return () => {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        window.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerleave', onLeave);
        if (frame) cancelAnimationFrame(frame);
      };
    }, []);

    return html`<${React.Fragment}>
      <div className="progress" ref=${progress} aria-hidden="true"></div>
      <div className="cursor-glow" ref=${glow} aria-hidden="true"></div>
      <div className="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
    <//>`;
  }

  // Types out one phrase at a time. Screen readers get the full sentence instead.
  function RotatingWords({ lead, words }) {
    const [text, setText] = useState('');
    const key = words.join('|');

    useEffect(() => {
      if (!words.length) return undefined;
      if (prefersReducedMotion()) {
        setText(words[0]);
        return undefined;
      }
      let w = 0;
      let i = 0;
      let deleting = false;
      let timer;
      const tick = () => {
        const word = words[w];
        if (!deleting) {
          i += 1;
          setText(word.slice(0, i));
          if (i === word.length) {
            deleting = true;
            timer = setTimeout(tick, 1700);
            return;
          }
          timer = setTimeout(tick, 70);
        } else {
          i -= 1;
          setText(word.slice(0, i));
          if (i === 0) {
            deleting = false;
            w = (w + 1) % words.length;
            timer = setTimeout(tick, 380);
            return;
          }
          timer = setTimeout(tick, 34);
        }
      };
      timer = setTimeout(tick, 700);
      return () => clearTimeout(timer);
    }, [key]);

    if (!words.length) return null;
    const spoken = words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0];
    return html`<p className="rolling">
      <span className="sr-only">${lead} ${spoken}.</span>
      <span aria-hidden="true">${lead} <span className="rolling-word">${text}</span><span className="caret"></span></span>
    </p>`;
  }

  // A slow scrolling strip of every skill. The duplicate set makes the loop seamless.
  function Marquee({ skills }) {
    const items = [];
    (skills || []).forEach((g) => g.items.forEach((i) => items.indexOf(i) === -1 && items.push(i)));
    if (!items.length) return null;
    return html`<div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        ${items.concat(items).map((t, i) => html`<span key=${i}>${t}</span>`)}
      </div>
    </div>`;
  }

  /* --------------------------------------------------------------- header */

  function Header({ name, theme, onTheme }) {
    return html`<header className="site-header">
      <div className="wrap bar">
        <a className="brand" href="#top" aria-label=${`${name}, back to top`}>${name}</a>
        <nav aria-label="Sections">
          <ul>
            ${NAV.map((n) => html`<li key=${n.id}><a href=${`#${n.id}`}>${n.label}</a></li>`)}
          </ul>
        </nav>
        <button
          className="icon-btn"
          type="button"
          onClick=${onTheme}
          aria-label=${theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          ${theme === 'dark' ? html`<${Sun} />` : html`<${Moon} />`}
        </button>
      </div>
    </header>`;
  }

  /* ------------------------------------------------------------ ask panel */

  function AskPanel({ profile, request }) {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const messagesRef = useRef([]);
    const busyRef = useRef(false);
    const abortRef = useRef(null);
    const logRef = useRef(null);
    const name = firstName(profile.name);
    const live = Boolean(profile.ai && profile.ai.live);

    useEffect(() => {
      messagesRef.current = messages;
      const el = logRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }, [messages]);

    const send = useCallback(async (text) => {
      const content = String(text || '').trim();
      if (!content || busyRef.current) return;
      const history = [...messagesRef.current, { role: 'user', content }];
      messagesRef.current = history;
      setMessages([...history, { role: 'assistant', content: '' }]);
      setInput('');
      setError('');
      busyRef.current = true;
      setBusy(true);
      const controller = new AbortController();
      abortRef.current = controller;
      let answer = '';
      try {
        await streamChat(
          history,
          (token) => {
            answer += token;
            setMessages((prev) => {
              const next = prev.slice();
              next[next.length - 1] = { role: 'assistant', content: answer };
              return next;
            });
          },
          controller.signal,
        );
      } catch (e) {
        if (e.name !== 'AbortError') {
          setError(e.message);
          if (!answer) setMessages((prev) => prev.slice(0, -1));
        }
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    }, []);

    // A project's "Ask about this" button sends a question from outside the panel.
    useEffect(() => {
      if (request) send(request.text);
    }, [request, send]);

    const reset = () => {
      if (abortRef.current) abortRef.current.abort();
      messagesRef.current = [];
      busyRef.current = false;
      setMessages([]);
      setBusy(false);
      setError('');
    };

    const onSubmit = (e) => {
      e.preventDefault();
      send(input);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send(input);
      }
    };

    const chips = (profile.suggestedQuestions || []).map((q) => q.replace('{name}', name));
    const last = messages.length - 1;

    return html`<aside className="ask" id="ask" aria-labelledby="ask-title">
      <div className="ask-head">
        <h2 id="ask-title">Ask about ${name}</h2>
        <span
          className=${`mode ${live ? 'live' : 'demo'}`}
          title=${live ? 'Answers are generated by Claude from the portfolio profile.' : 'Answers come from a simple keyword search of the profile. Add an API key on the server for live AI.'}
        >${live ? 'Live AI' : 'Demo mode'}</span>
        ${messages.length > 0 && html`<button type="button" className="link-btn" onClick=${reset}>Clear</button>`}
      </div>

      <div className="log" ref=${logRef} role="log" aria-live="polite" aria-label="Conversation">
        ${messages.length === 0 &&
        html`<div className="ask-empty">
          <p>Ask about projects, skills, experience or availability. Answers come from ${name}${"'"}s own profile, so they stay accurate.</p>
          <div className="chips">
            ${chips.map((q) => html`<button key=${q} type="button" className="chip" onClick=${() => send(q)}>${q}</button>`)}
          </div>
        </div>`}
        ${messages.map((m, i) =>
          html`<div key=${i} className=${`msg ${m.role}`}>
            ${m.role === 'user'
              ? m.content
              : m.content
                ? html`<${Rich} text=${m.content} />`
                : html`<span className="thinking">Thinking</span>`}
            ${busy && i === last && m.role === 'assistant' && m.content && html`<span className="caret" aria-hidden="true"></span>`}
          </div>`,
        )}
      </div>

      ${error && html`<div className="ask-error" role="alert">${error}</div>`}

      <form className="ask-form" onSubmit=${onSubmit}>
        <label className="sr-only" htmlFor="ask-input">Your question</label>
        <textarea
          id="ask-input"
          rows="1"
          maxLength="500"
          placeholder=${`Ask a question about ${name}`}
          value=${input}
          onChange=${(e) => setInput(e.target.value)}
          onKeyDown=${onKeyDown}
        ></textarea>
        <button className="send" type="submit" disabled=${busy || !input.trim()} aria-label="Send question"><${Send} /></button>
      </form>
    </aside>`;
  }

  /* ----------------------------------------------------------------- hero */

  function Hero({ profile, askRequest }) {
    const open = profile.availability && profile.availability.open;
    return html`<section className="hero wrap" id="top">
      <div className="hero-copy">
        ${profile.availability &&
        html`<p className=${`status ${open ? 'is-open' : ''}`}><span className="dot" aria-hidden="true"></span>${profile.availability.text}</p>`}
        <h1>${profile.tagline}</h1>
        <${RotatingWords} lead=${profile.rotatingLead || 'I build'} words=${profile.rotatingWords || []} />
        <p className="lede">${profile.intro}</p>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#contact">Get in touch</a>
          <a className="btn btn-ghost" href="#work">See my work</a>
        </div>
        <ul className="social">
          ${(profile.links || []).map(
            (l) => html`<li key=${l.label}><a href=${l.url} target="_blank" rel="noopener noreferrer">${l.label}</a></li>`,
          )}
        </ul>
      </div>
      <${AskPanel} profile=${profile} request=${askRequest} />
    </section>`;
  }

  /* ----------------------------------------------------------------- work */

  function Project({ project, index, open, onToggle, onAsk }) {
    const panelId = `project-${project.id}`;
    const links = project.links || {};
    const hue = (index * 67 + 232) % 360;
    // Moves the soft spotlight inside the row to follow the pointer.
    const onPointerMove = (e) => {
      const box = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty('--mx', `${e.clientX - box.left}px`);
      e.currentTarget.style.setProperty('--my', `${e.clientY - box.top}px`);
    };
    return html`<li className=${`project ${open ? 'is-open' : ''}`} onPointerMove=${onPointerMove}>
      <h3>
        <button type="button" className="project-head" aria-expanded=${open} aria-controls=${panelId} onClick=${onToggle}>
          <span className="project-title">${project.title}</span>
          <span className="project-summary">${project.summary}</span>
          <span className="project-meta">
            <span className="project-year">${project.year}</span>
            <span className="chev"><${Chevron} /></span>
          </span>
        </button>
      </h3>
      <div className="project-panel" id=${panelId}>
        <div className="project-inner">
          <div className="cover" style=${{ '--h': hue }} aria-hidden="true">
            <b>${project.title.charAt(0)}</b>
            <small>${(project.stack || []).slice(0, 4).map((s) => html`<span key=${s}>${s}</span>`)}</small>
          </div>
          <div className="project-body">
            <ul className="highlights">
              ${(project.highlights || []).map((h, i) => html`<li key=${i}>${h}</li>`)}
            </ul>
            <p className="stack">Built with ${(project.stack || []).join(', ')}.</p>
            <div className="project-actions">
              <button type="button" className="btn btn-primary btn-small" onClick=${() => onAsk(`Tell me about the ${project.title} project`)}>
                Ask the assistant about this
              </button>
              ${links.live && html`<a className="btn btn-ghost btn-small" href=${links.live} target="_blank" rel="noopener noreferrer">Visit site</a>`}
              ${links.repo && html`<a className="btn btn-ghost btn-small" href=${links.repo} target="_blank" rel="noopener noreferrer">View code</a>`}
            </div>
          </div>
        </div>
      </div>
    </li>`;
  }

  function Work({ projects, onAsk }) {
    const [openId, setOpenId] = useState(projects[0] ? projects[0].id : null);
    return html`<section className="section wrap reveal" id="work">
      <h2>Selected work</h2>
      <ul className="projects">
        ${projects.map(
          (p, index) => html`<${Project}
            key=${p.id}
            project=${p}
            index=${index}
            open=${openId === p.id}
            onToggle=${() => setOpenId(openId === p.id ? null : p.id)}
            onAsk=${onAsk}
          />`,
        )}
      </ul>
    </section>`;
  }

  /* ---------------------------------------------------------------- about */

  function About({ profile }) {
    return html`<section className="section wrap reveal" id="about">
      <h2>About me</h2>
      <div className="about">
        <div>${(profile.about || []).map((p, i) => html`<p key=${i}>${p}</p>`)}</div>
        <dl className="skills">
          ${(profile.skills || []).map(
            (s) => html`<div key=${s.group}><dt>${s.group}</dt><dd>${s.items.join(', ')}</dd></div>`,
          )}
        </dl>
      </div>
    </section>`;
  }

  function Journey({ profile }) {
    return html`<section className="section wrap reveal" id="journey">
      <h2>Journey</h2>
      <ol className="timeline">
        ${(profile.journey || []).map(
          (e) => html`<li key=${e.company + e.period}>
            <span className="when">${e.period}</span>
            <span className="rail" aria-hidden="true"></span>
            <div className="what">
              <h3>${e.role}, ${e.company}</h3>
              <ul>${(e.points || []).map((p, i) => html`<li key=${i}>${p}</li>`)}</ul>
            </div>
          </li>`,
        )}
      </ol>
      ${(profile.education || []).length > 0 &&
      html`<div className="education">
        ${profile.education.map(
          (ed) => html`<span key=${ed.title}><strong>${ed.title}</strong>, ${ed.place} (${ed.period})</span>`,
        )}
      </div>`}
    </section>`;
  }

  /* ------------------------------------------------------------ fit check */

  function Meter({ score }) {
    const [width, setWidth] = useState(0);
    useEffect(() => {
      const id = requestAnimationFrame(() => setWidth(score));
      return () => cancelAnimationFrame(id);
    }, [score]);
    return html`<div className="meter" role="img" aria-label=${`Match score ${score} out of 100`}>
      <span style=${{ width: `${width}%` }}></span>
    </div>`;
  }

  function FitCheck({ name }) {
    const [jd, setJd] = useState('');
    const [status, setStatus] = useState('idle');
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);

    const run = async (e) => {
      e.preventDefault();
      if (status === 'loading') return;
      setStatus('loading');
      setError('');
      try {
        const data = await postJson('/api/fit', { jobDescription: jd });
        setResult(data);
        setStatus('done');
      } catch (err) {
        setError(err.message);
        setStatus('error');
      }
    };

    const copy = async () => {
      try {
        await navigator.clipboard.writeText(result.pitch);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (e) {
        setError('Copy failed. Select the text and copy it manually.');
      }
    };

    return html`<section className="section wrap reveal" id="fit">
      <h2>Would ${name} suit your role?</h2>
      <div className="fit">
        <form onSubmit=${run}>
          <p className="section-intro">Paste a job description. You will get an honest read on where the match is strong and where it is not.</p>
          <label className="field">
            <span>Job description</span>
            <textarea
              value=${jd}
              onChange=${(e) => setJd(e.target.value)}
              maxLength="6000"
              placeholder="Paste the role, responsibilities and requirements here"
              required
            ></textarea>
          </label>
          <div className="row-actions">
            <button className="btn btn-primary" type="submit" disabled=${status === 'loading' || jd.trim().length < 40}>
              ${status === 'loading' ? 'Analysing...' : 'Check the fit'}
            </button>
            <button className="btn btn-ghost" type="button" onClick=${() => setJd(SAMPLE_JOB)}>Use a sample</button>
          </div>
          ${error && html`<p className="error" role="alert">${error}</p>`}
        </form>

        <div className="result" aria-live="polite">
          ${status !== 'done' || !result
            ? html`<p className="result-empty">${status === 'loading' ? 'Reading the job description and comparing it with the profile.' : 'Your result will appear here.'}</p>`
            : html`<div>
                <div className="meter-row">
                  <${Meter} score=${result.score} />
                  <p className="score"><strong>${result.score}</strong>out of 100</p>
                </div>
                <p className="verdict">${result.verdict}</p>
                <h3>Where there is a match</h3>
                ${result.strengths.length
                  ? html`<ul>${result.strengths.map((s, i) => html`<li key=${i}>${s.point}<span>${s.evidence}</span></li>`)}</ul>`
                  : html`<p className="note">No clear matches were found.</p>`}
                <h3>Where there is not</h3>
                ${result.gaps.length
                  ? html`<ul className="gaps">${result.gaps.map((g, i) => html`<li key=${i}>${g}</li>`)}</ul>`
                  : html`<p className="note">No clear gaps were found.</p>`}
                <h3>A possible opening for a cover letter</h3>
                <p className="pitch">${result.pitch}</p>
                <button type="button" className="btn btn-ghost btn-small" onClick=${copy}>${copied ? 'Copied' : 'Copy text'}</button>
                ${result.mode === 'demo' &&
                html`<p className="note">This is a basic keyword comparison. With an API key on the server, Claude writes a deeper analysis.</p>`}
              </div>`}
        </div>
      </div>
    </section>`;
  }

  /* -------------------------------------------------------------- contact */

  function Contact({ profile }) {
    const [form, setForm] = useState({ name: '', email: '', message: '', website: '' });
    const [status, setStatus] = useState('idle');
    const [error, setError] = useState('');
    const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

    const submit = async (e) => {
      e.preventDefault();
      if (status === 'sending') return;
      setStatus('sending');
      setError('');
      try {
        await postJson('/api/contact', form);
        setStatus('sent');
      } catch (err) {
        setError(err.message);
        setStatus('idle');
      }
    };

    return html`<section className="section wrap reveal" id="contact">
      <div className="contact">
        <div className="contact-copy">
          <h2 style=${{ marginBottom: '18px' }}>Let${"'"}s talk</h2>
          <p>Have a role, a project or a question? Send a message and ${firstName(profile.name)} will get back to you.</p>
          <p>Prefer email? Write to <a href=${`mailto:${profile.email}`}>${profile.email}</a>.</p>
        </div>

        ${status === 'sent'
          ? html`<div className="sent" role="status">
              <h3>Message sent</h3>
              <p>Thanks, ${form.name}. Your message has been delivered.</p>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick=${() => {
                  setForm({ name: '', email: '', message: '', website: '' });
                  setStatus('idle');
                }}
              >Send another message</button>
            </div>`
          : html`<form onSubmit=${submit} noValidate>
              <label className="field"><span>Your name</span>
                <input type="text" value=${form.name} onChange=${set('name')} autoComplete="name" maxLength="100" required />
              </label>
              <label className="field"><span>Your email</span>
                <input type="email" value=${form.email} onChange=${set('email')} autoComplete="email" maxLength="200" required />
              </label>
              <label className="field"><span>Message</span>
                <textarea value=${form.message} onChange=${set('message')} maxLength="3000" required></textarea>
              </label>
              <div className="hp" aria-hidden="true">
                <label>Leave this empty<input type="text" tabIndex="-1" autoComplete="off" value=${form.website} onChange=${set('website')} /></label>
              </div>
              <div className="row-actions">
                <button className="btn btn-primary" type="submit" disabled=${status === 'sending'}>
                  ${status === 'sending' ? 'Sending...' : 'Send message'}
                </button>
              </div>
              ${error && html`<p className="error" role="alert">${error}</p>`}
            </form>`}
      </div>
    </section>`;
  }

  function Footer({ profile }) {
    return html`<footer className="site-footer">
      <div className="wrap footer-row">
        <span>${new Date().getFullYear()} ${profile.name}. Built with React, Node.js and Claude.</span>
        <ul>
          ${(profile.links || []).map(
            (l) => html`<li key=${l.label}><a href=${l.url} target="_blank" rel="noopener noreferrer">${l.label}</a></li>`,
          )}
        </ul>
      </div>
      <div className="wordmark" aria-hidden="true">${profile.name}</div>
    </footer>`;
  }

  /* ------------------------------------------------------------------ app */

  function App() {
    const [profile, setProfile] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'light');
    const [askRequest, setAskRequest] = useState(null);

    const load = useCallback(() => {
      setLoadError('');
      fetch('/api/profile')
        .then((r) => {
          if (!r.ok) throw new Error('bad status');
          return r.json();
        })
        .then(setProfile)
        .catch(() => setLoadError('The portfolio data could not be loaded.'));
    }, []);

    useEffect(load, [load]);

    useEffect(() => {
      document.documentElement.setAttribute('data-theme', theme);
    }, [theme]);

    useEffect(() => {
      if (!profile) return;
      document.title = `${profile.name}, ${profile.role}`;
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', profile.intro);
    }, [profile]);

    // Sections fade in once as they scroll into view. Without this effect they simply stay visible.
    useEffect(() => {
      if (!profile) return undefined;
      const targets = document.querySelectorAll('.reveal');
      if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
        targets.forEach((el) => el.classList.add('in'));
        return undefined;
      }
      document.documentElement.classList.add('reveal-on');
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('in');
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1, rootMargin: '0px 0px -6% 0px' },
      );
      targets.forEach((el) => observer.observe(el));
      return () => observer.disconnect();
    }, [profile]);

    const toggleTheme = () => {
      const next = theme === 'dark' ? 'light' : 'dark';
      setTheme(next);
      try {
        localStorage.setItem('theme', next);
      } catch (e) {
        /* storage blocked */
      }
    };

    const askAbout = useCallback((text) => {
      setAskRequest({ id: Date.now(), text });
      const top = document.getElementById('top');
      if (top) top.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }, []);

    if (loadError) {
      return html`<main className="state" id="main">
        <p>${loadError}</p>
        <div><button className="btn btn-primary" type="button" onClick=${load}>Try again</button></div>
      </main>`;
    }
    if (!profile) return html`<main className="state" id="main"><p>Loading</p></main>`;

    return html`<${React.Fragment}>
      <${Ambient} />
      <${Header} name=${profile.name} theme=${theme} onTheme=${toggleTheme} />
      <main id="main">
        <${Hero} profile=${profile} />
        <${Marquee} skills=${profile.skills} />
        <${Work} projects=${profile.projects || []} onAsk=${askAbout} />
        <${About} profile=${profile} />
        <${Journey} profile=${profile} />
        <${FitCheck} name=${firstName(profile.name)} />
        <${Contact} profile=${profile} />
      </main>
      <${Footer} profile=${profile} />
    <//>`;
  }

  ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
})();
