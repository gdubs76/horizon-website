(function () {
  const cfg = window.HORIZON_CONFIG || {};
  const ext = (a, url) => { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; };

  // Booking + demo links
  if (cfg.bookingUrl) document.querySelectorAll('[data-book]').forEach(a => ext(a, cfg.bookingUrl));
  const demoUrl = cfg.demoBookingUrl || cfg.bookingUrl;
  if (demoUrl) document.querySelectorAll('[data-demo-book]').forEach(a => ext(a, demoUrl));
  const vid = document.querySelector('[data-demo-video]');
  if (cfg.demoVideoUrl && vid) { vid.href = cfg.demoVideoUrl; vid.hidden = false; }
  if (cfg.email) {
    const line = document.querySelector('[data-email-line]'), a = document.querySelector('[data-email]');
    a.href = 'mailto:' + cfg.email; a.textContent = cfg.email; line.hidden = false;
  }
  const y = document.querySelector('[data-year]'); if (y) y.textContent = new Date().getFullYear();

  // Nav background on scroll
  const nav = document.querySelector('[data-nav]');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 40);
  onScroll(); window.addEventListener('scroll', onScroll, { passive: true });

  // Reveal
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }) : null;
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = ((i % 3) * 80) + 'ms';
    io ? io.observe(el) : el.classList.add('is-in');
  });

  // Calculator
  const calc = document.querySelector('[data-calc]');
  if (calc) {
    const rev = calc.querySelector('[data-rev]'), hrs = calc.querySelector('[data-hours]'), eng = calc.querySelector('[data-eng]');
    const out = calc.querySelector('[data-cost]'), cmp = calc.querySelector('[data-compare]');
    const fmt = n => '$' + Math.round(n).toLocaleString('en-US');
    const BUNDLE_TOP = 19500;
    const update = () => {
      const r = Math.max(0, +rev.value || 0), h = Math.max(0, +hrs.value || 0), e = Math.max(0, +eng.value || 0);
      const cost = r * h + e * h * 150 + (h > 0 ? e * 4 * 150 : 0); // incident hours + ~4 hrs follow-up each
      out.textContent = fmt(cost);
      const x = cost / BUNDLE_TOP;
      cmp.textContent = cost <= 0 ? 'Enter your numbers to compare.'
        : x >= 1 ? `That is about ${x.toFixed(1)}x the top price of a Launch Readiness Bundle.`
        : `That is about ${Math.round(x * 100)}% of the top price of a Launch Readiness Bundle.`;
    };
    calc.addEventListener('input', update); update();
  }

  // Demo report
  const range = (a, b, s) => { const r = []; for (let v = a; v <= b; v += s) r.push(v); return r; };
  const vu1 = range(0, 2000, 100);
  const vu2 = range(0, 4000, 200);
  const t3 = range(0, 600, 20);
  const scenarios = {
    load: {
      title: 'p95 latency and error rate as virtual users ramp to 2x projected peak (1,000 VUs = peak)',
      x: vu1, xLabel: 'Virtual users',
      p95: vu1.map(v => Math.round(175 + 0.00006 * v * v + v * 0.01)),
      err: vu1.map(v => +(0.02 + Math.pow(v / 2000, 1.6) * 0.07).toFixed(3)),
      slo: 500, verdict: ['PASS', ''],
      kpis: [['p95 at 2x peak', '415 ms'], ['Error rate', '0.09%'], ['Throughput', '1,840/s'], ['Peak CPU', '71%']],
      finding: 'Checkout meets its 500 ms SLO at 2x projected peak. The inventory service database pool reaches 82% at 2x, so it is the first thing to watch before traffic grows further.'
    },
    stress: {
      title: 'Step-load beyond peak until failure (1,000 VUs = current peak)',
      x: vu2, xLabel: 'Virtual users',
      p95: vu2.map(v => v <= 3000 ? Math.round(180 + v * 0.07) : Math.round(390 + Math.pow((v - 3000) / 100, 2.05) * 22)),
      err: vu2.map(v => v <= 3000 ? 0.05 : +Math.min(18, 0.05 + Math.pow((v - 3000) / 200, 2) * 0.75).toFixed(2)),
      slo: 500, verdict: ['BREAKPOINT 3.2x', 'is-warn'],
      kpis: [['Breaking point', '3,200 VUs'], ['First to fail', 'DB pool'], ['Recovery time', '94 s'], ['Max throughput', '2,950/s']],
      finding: 'The system sustains about 3.2x current peak before database connection saturation. Errors then cascade to the payment API. It recovers cleanly 94 seconds after load drops.'
    },
    spike: {
      title: 'Sudden 10x surge at 2:00, held for 2 minutes',
      x: t3.map(s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`), xLabel: 'Elapsed time',
      p95: t3.map(s => s < 120 ? 190 : s < 140 ? 1350 : s < 212 ? Math.round(1900 - (s - 140) * 6) : s < 240 ? 330 : 200),
      err: t3.map(s => s < 120 ? 0.03 : s < 212 ? +(3.6 - (s - 120) * 0.025).toFixed(2) : 0.05),
      slo: 500, verdict: ['SLO BREACH 92 s', 'is-fail'],
      kpis: [['Time to scale', '92 s'], ['Peak p95', '1.9 s'], ['Errors in spike', '2.4%'], ['Error budget used', '31%']],
      finding: 'Autoscaling works, but new capacity takes 92 seconds to arrive, so the first minute and a half of a launch spike breaches the SLO. Pre-warming capacity before announced launches closes the gap.'
    }
  };

  const side = document.querySelector('.report__side');
  const verdictEl = document.querySelector('[data-verdict]');
  const kpisEl = document.querySelector('[data-kpis]');
  const findingEl = document.querySelector('[data-finding]');
  const titleEl = document.querySelector('[data-chart-title]');
  let chart;

  const renderSide = s => {
    verdictEl.textContent = s.verdict[0];
    verdictEl.className = 'verdict ' + s.verdict[1];
    kpisEl.innerHTML = s.kpis.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    findingEl.textContent = s.finding;
    titleEl.textContent = s.title;
  };

  const draw = key => {
    const s = scenarios[key];
    renderSide(s);
    if (!window.Chart) return;
    const amber = '#f0913a', red = '#e07a6a', grid = 'rgba(244,239,230,0.07)', tick = '#a9b1c1';
    const data = {
      labels: s.x,
      datasets: [
        { label: 'p95 latency (ms)', data: s.p95, borderColor: amber, backgroundColor: 'rgba(240,145,58,0.12)', fill: true, tension: 0.35, pointRadius: 0, borderWidth: 2.5, yAxisID: 'y' },
        { label: 'Error rate (%)', data: s.err, borderColor: red, borderDash: [], tension: 0.35, pointRadius: 0, borderWidth: 1.75, yAxisID: 'y2' },
        { label: 'SLO (500 ms)', data: s.x.map(() => s.slo), borderColor: 'rgba(244,239,230,0.45)', borderDash: [6, 6], pointRadius: 0, borderWidth: 1.25, yAxisID: 'y' }
      ]
    };
    if (chart) { chart.data = data; chart.options.scales.x.title.text = s.xLabel; chart.update(); return; }
    Chart.defaults.font.family = "'JetBrains Mono', monospace";
    Chart.defaults.font.size = 11;
    chart = new Chart(document.getElementById('chart'), {
      type: 'line', data,
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 700, easing: 'easeOutQuart' },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { color: tick, boxWidth: 14, boxHeight: 2, padding: 16 } },
          tooltip: { backgroundColor: '#0b1426', borderColor: 'rgba(244,239,230,0.15)', borderWidth: 1, titleColor: '#f4efe6', bodyColor: '#d8dce4', padding: 10 }
        },
        scales: {
          x: { grid: { color: grid }, ticks: { color: tick, maxTicksLimit: 8, maxRotation: 0 }, title: { display: true, text: s.xLabel, color: tick } },
          y: { position: 'left', beginAtZero: true, grid: { color: grid }, ticks: { color: tick, callback: v => v + ' ms' } },
          y2: { position: 'right', beginAtZero: true, grid: { display: false }, ticks: { color: red, callback: v => v + '%' } }
        }
      }
    });
  };

  const tabs = document.querySelectorAll('[data-scenario]');
  const select = btn => {
    tabs.forEach(t => { const on = t === btn; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    side.classList.add('is-swapping');
    setTimeout(() => { draw(btn.dataset.scenario); side.classList.remove('is-swapping'); }, 160);
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); select(n);
      }
    });
  });

  const start = () => draw('load');
  if (window.Chart) start(); else window.addEventListener('load', start);
})();
