(() => {
  const app = document.querySelector('.portfolio-app');
  const apiUrl = app.dataset.apiUrl;
  const personalUrl = app.dataset.personalUrl || '/personal/';
  const state = {
    stocks: [],
    logs: [],
    quotes: {},
    intraday: null,
    performancePeriod: 'all',
    graphView: 'portfolio-value'
  };

  const periods = {
    all: {
      label: 'All time',
      gainLabel: 'Gain including dividends',
      percentLabel: 'Gain including dividends %',
      tableGainLabel: 'Gain including dividends',
      tablePercentLabel: 'Gain including dividends %'
    },
    year: {
      label: 'Last year',
      gainLabel: 'Last year gain/loss',
      percentLabel: 'Last year gain/loss %',
      tableGainLabel: 'Last year gain/loss',
      tablePercentLabel: 'Last year %',
      startDate: () => shiftedDate({ years: -1 })
    },
    quarter: {
      label: 'Last quarter',
      gainLabel: 'Last quarter gain/loss',
      percentLabel: 'Last quarter gain/loss %',
      tableGainLabel: 'Last quarter gain/loss',
      tablePercentLabel: 'Last quarter %',
      startDate: () => shiftedDate({ months: -3 })
    },
    month: {
      label: 'Last month',
      gainLabel: 'Last month gain/loss',
      percentLabel: 'Last month gain/loss %',
      tableGainLabel: 'Last month gain/loss',
      tablePercentLabel: 'Last month %',
      startDate: () => shiftedDate({ months: -1 })
    },
    week: {
      label: 'Last week',
      gainLabel: 'Last week gain/loss',
      percentLabel: 'Last week gain/loss %',
      tableGainLabel: 'Last week gain/loss',
      tablePercentLabel: 'Last week %',
      startDate: () => shiftedDate({ days: -7 })
    },
    day: {
      label: 'Last day',
      gainLabel: 'Last day gain/loss',
      percentLabel: 'Last day gain/loss %',
      tableGainLabel: 'Last day gain/loss',
      tablePercentLabel: 'Last day %',
      startDate: () => shiftedDate({ days: -1 })
    }
  };

  const els = {
    workspace: document.getElementById('portfolio-workspace'),
    lockButton: document.getElementById('portfolio-lock-button'),
    openStockDialog: document.getElementById('open-stock-dialog'),
    openLogDialog: document.getElementById('open-log-dialog'),
    stockDialog: document.getElementById('stock-dialog'),
    logDialog: document.getElementById('log-dialog'),
    stockForm: document.getElementById('stock-form'),
    logForm: document.getElementById('log-form'),
    logStock: document.getElementById('log-stock'),
    logDate: document.getElementById('log-date'),
    rows: document.getElementById('portfolio-rows'),
    logs: document.getElementById('portfolio-logs'),
    status: document.getElementById('portfolio-status'),
    performancePeriod: document.getElementById('performance-period'),
    summaryValue: document.getElementById('summary-value'),
    summaryCost: document.getElementById('summary-cost'),
    summaryGainLabel: document.getElementById('summary-gain-label'),
    summaryPercentLabel: document.getElementById('summary-percent-label'),
    summaryGain: document.getElementById('summary-gain'),
    summaryPercent: document.getElementById('summary-percent'),
    tableGainHeading: document.getElementById('table-gain-heading'),
    tablePercentHeading: document.getElementById('table-percent-heading'),
    graph: document.getElementById('portfolio-graph')
  };

  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });
  const graphViews = {
    'portfolio-value': {
      label: 'Portfolio value',
      description: 'Portfolio value and money invested',
      value: (metrics) => metrics.value,
      formatValue: money.format
    },
    'gain-loss': {
      label: 'Gain including dividends',
      description: 'Current value minus money invested',
      value: (metrics) => metrics.gain,
      formatValue: money.format
    },
    'gain-loss-percent': {
      label: 'Gain including dividends %',
      description: 'Gain including dividends divided by money invested',
      value: (metrics) => metrics.moneyInvested > 0 ? metrics.gain / metrics.moneyInvested * 100 : null,
      formatValue: (value) => percent.format(value / 100)
    }
  };
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
  const logDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const graphDate = new Intl.DateTimeFormat('en-US', { month: '2-digit', year: '2-digit', timeZone: 'UTC' });
  const graphReadoutDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const REQUEST_TIMEOUT_MS = 20000;
  let portfolioGraph = null;
  let graphViewButton = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionAnimations = new Map();
  let graphMotionFrame = 0;
  let graphMotion = null;

  function animateFeedback(element, keyframes, duration) {
    motionAnimations.get(element)?.cancel();
    if (!element?.animate || document.hidden) return null;
    const animation = element.animate(keyframes, {
      duration,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
    });
    motionAnimations.set(element, animation);
    const clear = () => {
      if (motionAnimations.get(element) === animation) motionAnimations.delete(element);
    };
    animation.addEventListener('finish', clear, { once: true });
    animation.addEventListener('cancel', clear, { once: true });
    return animation;
  }

  function stopMotion() {
    window.cancelAnimationFrame(graphMotionFrame);
    motionAnimations.forEach((animation) => animation.cancel());
    motionAnimations.clear();
  }

  reducedMotion.addEventListener('change', stopMotion);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMotion();
  });

  function updateSummaryValue(element, text) {
    const changed = element.textContent !== text;
    element.textContent = text;
    if (!changed) return;
    // Keep the final financial value readable throughout the acknowledgment.
    animateFeedback(element.parentElement, [
      { backgroundColor: 'color-mix(in srgb, var(--site-text) 12%, var(--portfolio-surface))' },
      { backgroundColor: 'var(--portfolio-surface)' }
    ], reducedMotion.matches ? 140 : 360);
  }

  function setStatus(message, isError = false) {
    const changed = els.status.textContent !== message;
    els.status.textContent = message;
    els.status.classList.toggle('portfolio-negative', isError);
    els.status.classList.toggle('is-loading', !isError && message.endsWith('...'));
    els.status.setAttribute('aria-busy', String(!isError && message.endsWith('...')));
    if (changed && message) {
      animateFeedback(els.status, [{ opacity: 0.65 }, { opacity: 1 }], reducedMotion.matches ? 100 : 180);
    }
  }

  function setButtonLoading(button, isLoading, loadingText = 'Working...') {
    if (!button) return;
    if (!button.dataset.defaultText) {
      button.dataset.defaultText = button.textContent;
    }
    button.classList.toggle('is-loading', isLoading);
    button.setAttribute('aria-busy', String(isLoading));
    button.textContent = isLoading ? loadingText : button.dataset.defaultText;
    button.disabled = isLoading || (button.form ? !formIsComplete(button.form) : false);
  }

  function formIsComplete(form) {
    const requiredTextFields = form.querySelectorAll('input[required][type="text"], input[required][type="search"], textarea[required]');
    return form.checkValidity() && [...requiredTextFields].every((field) => field.value.trim());
  }

  function syncSubmitButton(form) {
    const button = form.querySelector('button[type="submit"]');
    if (!button || button.classList.contains('is-loading')) return;
    button.disabled = !formIsComplete(form);
  }

  function watchFormCompletion(form) {
    form.addEventListener('input', () => syncSubmitButton(form));
    form.addEventListener('change', () => syncSubmitButton(form));
    form.addEventListener('reset', () => setTimeout(() => syncSubmitButton(form), 0));
    syncSubmitButton(form);
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  async function hasSession() {
    return Boolean(await window.PersonalAuth.session());
  }

  function redirectToPersonal() {
    const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
    window.location.href = `${personalUrl}?next=${next}`;
  }

  function lockMotionDelay() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220;
  }

  function openDialog(dialog) {
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
      return;
    }
    dialog.setAttribute('open', '');
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') {
      if (!dialog.open) return;
      dialog.close();
      return;
    }
    dialog.removeAttribute('open');
  }

  async function api(action, payload = {}) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response;
    try {
      response = await window.PersonalAuth.authorizedFetch(apiUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({ action, ...payload }),
        signal: controller.signal
      });
    } catch (error) {
      if (controller.signal.aborted) throw new Error('The request timed out. Check your connection and try again.');
      if (error instanceof TypeError) throw new Error('Unable to reach the portfolio service. Check your connection and try again.');
      throw error;
    } finally {
      window.clearTimeout(timeout);
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || 'The portfolio request failed.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function sharesForLog(log) {
    return Number(log.total_purchase_amount) / Number(log.purchase_price);
  }

  function shiftedDate({ years = 0, months = 0, days = 0 }) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    if (years) date.setFullYear(date.getFullYear() + years);
    if (months) date.setMonth(date.getMonth() + months);
    if (days) date.setDate(date.getDate() + days);
    return date;
  }

  function dateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function logIsBefore(log, key) {
    return String(log.logged_at) < key;
  }

  function logIsOnOrAfter(log, key) {
    return String(log.logged_at) >= key;
  }

  function historicalCloseAtOrBefore(symbol, key) {
    const history = state.quotes[symbol]?.history || [];
    for (let index = history.length - 1; index >= 0; index -= 1) {
      if (history[index].date <= key && Number.isFinite(Number(history[index].close))) {
        return Number(history[index].close);
      }
    }
    return null;
  }

  function logsThrough(key, stockId = null) {
    return state.logs.filter((log) => (
      (!stockId || log.stock_id === stockId) && String(log.logged_at) <= key
    ));
  }

  function portfolioMetricsAt(key, prices) {
    const stocks = state.stocks.map((stock) => {
      const stockLogs = logsThrough(key, stock.id);
      const shares = stockLogs.reduce((sum, log) => sum + sharesForLog(log), 0);
      const moneyInvested = moneyInvestedForLogs(stockLogs);
      const price = prices ? prices.get(stock.symbol) ?? null : historicalCloseAtOrBefore(stock.symbol, key);
      const avgPurchase = shares > 0 ? costBasisForLogs(stockLogs) / shares : 0;
      const value = price === null ? null : shares * price;
      return {
        stock,
        shares,
        price,
        avgPurchase,
        moneyInvested,
        value,
        gain: value === null ? null : value - moneyInvested
      };
    }).filter((item) => item.shares > 0);

    const available = stocks.length > 0 && stocks.every((item) => item.value !== null);
    const value = available ? stocks.reduce((sum, item) => sum + item.value, 0) : null;
    const moneyInvested = stocks.reduce((sum, item) => sum + item.moneyInvested, 0);
    return { key, stocks, value, moneyInvested, gain: value === null ? null : value - moneyInvested };
  }

  function graphDates() {
    const firstLog = state.logs.reduce((first, log) => (
      !first || String(log.logged_at) < first ? String(log.logged_at) : first
    ), null);
    if (!firstLog) return [];
    return [...new Set(state.stocks.flatMap((stock) => (
      (state.quotes[stock.symbol]?.history || []).map((point) => point.date)
    )))].filter((key) => key >= firstLog).sort();
  }

  function graphStartDate() {
    const period = periods[state.performancePeriod] || periods.all;
    return period.startDate ? dateKey(period.startDate()) : null;
  }

  const sessionTime = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York'
  });

  function intradayData() {
    const updates = new Map();
    for (const stock of state.stocks) {
      for (const { date, close } of state.intraday?.[stock.symbol] || []) {
        if (!updates.has(date)) updates.set(date, []);
        updates.get(date).push([stock.symbol, close]);
      }
    }
    const times = [...updates.keys()].sort();
    const session = times.at(-1)?.slice(0, 10);
    const prices = new Map();
    const data = [];
    for (const x of times) {
      if (!x.startsWith(session)) continue;
      // Carry earlier quotes forward, never use a later close to fill a gap.
      for (const [symbol, close] of updates.get(x)) prices.set(symbol, close);
      const metrics = portfolioMetricsAt(session, prices);
      if (metrics.value === null) continue;
      const events = data.length ? [] : state.logs.filter(log => log.logged_at === session);
      data.push({ x, y: metrics.value, metrics, events });
    }
    return data;
  }

  async function loadIntraday() {
    if (state.performancePeriod !== 'day' || !state.stocks.length || state.intraday) return;
    const quotes = state.quotes;
    const points = await api('intraday').catch(() => null);
    if (quotes !== state.quotes) return;
    state.intraday = points;
    if (state.performancePeriod !== 'day') return;
    renderGraph();
    if (!intradayData().length) {
      state.intraday = null;
      setStatus('Five-minute prices unavailable. Showing daily history.');
    }
  }

  function graphData() {
    if (state.performancePeriod === 'day') {
      const points = intradayData();
      if (points.length) return points;
    }
    const startDate = graphStartDate();
    const dates = state.performancePeriod === 'day'
      ? graphDates().slice(-2)
      : graphDates().filter((key) => !startDate || key >= startDate);
    const data = dates.map((key) => {
      const metrics = portfolioMetricsAt(key);
      return {
        x: key,
        y: metrics.value,
        metrics,
        events: []
      };
    }).filter((point) => Number.isFinite(point.y));
    state.logs.forEach((log) => {
      const point = data.find((item) => item.x >= String(log.logged_at));
      if (point) point.events.push(log);
    });
    return data;
  }

  function eventPoints(data, entryType) {
    const start = data[0]?.x.slice(0, 10);
    return state.logs.filter((log) => log.entry_type === entryType && (!start || String(log.logged_at) >= start)).map((log) => {
      const date = data.find((point) => point.x >= String(log.logged_at));
      return date ? { ...date, event: log } : null;
    }).filter(Boolean);
  }

  function graphEventCopy(event) {
    return event.entry_type === 'reinvested_dividend' ? 'Reinvested dividend' : 'Additional investment';
  }

  function renderGraphDetail(point) {
    const readout = els.graph.querySelector('.site-graph-readout');
    if (!readout || !point?.metrics) return;
    const { metrics, events } = point;
    const detail = document.createElement('div');
    detail.className = 'portfolio-graph-detail';
    detail.innerHTML = `
      <div class="portfolio-graph-detail-summary">
        <p><span>Total value</span><strong>${money.format(metrics.value)}</strong></p>
        <p><span>Money invested</span><strong>${money.format(metrics.moneyInvested)}</strong></p>
        <p><span>Gain including dividends</span><strong class="${gainClass(metrics.gain)}">${money.format(metrics.gain)}${metrics.moneyInvested > 0 ? ` (${(metrics.gain / metrics.moneyInvested * 100).toFixed(2)}%)` : ''}</strong></p>
      </div>
    `;

    if (events.length) {
      const section = document.createElement('section');
      section.className = 'portfolio-graph-detail-section';
      section.innerHTML = '<h4>Activity on this date</h4>';
      const list = document.createElement('ul');
      list.className = 'portfolio-graph-event-list';
      list.innerHTML = events.map((event) => {
        const stock = state.stocks.find((item) => item.id === event.stock_id);
        const investment = event.entry_type === 'additional_investment';
        return `<li><span class="portfolio-graph-event-type ${investment ? 'is-investment' : ''}">${graphEventCopy(event)}</span> <strong>${escapeHtml(stock?.symbol || 'Deleted stock')}</strong> — ${money.format(Number(event.total_purchase_amount))} at ${money.format(Number(event.purchase_price))} on ${graphReadoutDate.format(new Date(`${escapeHtml(event.logged_at)}T00:00:00Z`))}</li>`;
      }).join('');
      section.append(list);
      detail.append(section);
    }

    if (metrics.stocks.length) {
      const section = document.createElement('section');
      section.className = 'portfolio-graph-detail-section';
      section.innerHTML = '<h4>Holdings at this point</h4>';
      const list = document.createElement('ul');
      list.className = 'portfolio-graph-stock-list';
      list.innerHTML = metrics.stocks.map((item) => `<li><strong>${escapeHtml(item.stock.symbol)}</strong><span>Price ${money.format(item.price)}</span><span>Avg purchase price ${money.format(item.avgPurchase)}</span><span class="${gainClass(item.gain)}">Gain including dividends ${money.format(item.gain)}</span></li>`).join('');
      section.append(list);
      detail.append(section);
    }
    readout.append(detail);
  }

  function renderGraph() {
    if (!window.SiteGraph || !els.graph) return;
    window.cancelAnimationFrame(graphMotionFrame);
    graphMotion?.cancel();
    const view = graphViews[state.graphView];
    const isValueView = state.graphView === 'portfolio-value';
    const historicalData = graphData();
    const intraday = historicalData[0]?.x.includes('T');
    const data = historicalData.map((point) => ({ ...point, y: view.value(point.metrics) }))
      .filter((point) => Number.isFinite(point.y));
    const restoreViewFocus = graphViewButton && document.activeElement === graphViewButton;
    els.graph.setAttribute('aria-busy', 'false');
    const series = [{
      id: state.graphView,
      label: view.label,
      color: 'var(--site-text)',
      area: isValueView,
      areaOpacity: 0.08,
      strokeWidth: 2.5,
      data,
      formatValue: view.formatValue
    }];
    if (isValueView && !intraday) series.push({
      id: 'money-invested',
      label: 'Money invested',
      color: 'var(--portfolio-muted)',
      lineStyle: 'dashed',
      curve: 'step-after',
      strokeWidth: 2,
      data: data.map((point) => ({ x: point.x, y: point.metrics.moneyInvested })),
      formatValue: (value) => money.format(value)
    });
    series.push({
      id: 'additional-investment',
      label: 'Additional investment',
      color: 'var(--site-accent)',
      line: false,
      points: 'all',
      pointSize: 4.5,
      className: 'portfolio-graph-investment',
      interactive: false,
      legendMarker: 'point',
      data: eventPoints(data, 'additional_investment'),
      formatValue: view.formatValue
    }, {
      id: 'reinvested-dividend',
      label: 'Reinvested dividend',
      color: 'var(--site-text)',
      line: false,
      points: 'all',
      pointSize: 4.5,
      className: 'portfolio-graph-dividend',
      interactive: false,
      legendMarker: 'point',
      legendFill: 'var(--site-text)',
      legendBorder: 'var(--site-text)',
      data: eventPoints(data, 'reinvested_dividend'),
      formatValue: view.formatValue
    });
    const config = {
      title: view.label,
      description: '',
      ariaLabel: `${view.description} over time. Use left and right arrow keys to inspect dates.`,
      height: 340,
      className: 'portfolio-value-graph',
      margins: { top: 10, right: 18, bottom: 45, left: 'auto' },
      legend: { show: true, position: 'top' },
      interaction: { enabled: true, selectLast: true },
      xAxis: {
        type: 'time',
        ticks: intraday ? 4 : 6,
        formatTick: (value) => intraday ? sessionTime.format(value) : graphDate.format(value),
        formatValue: (value) => intraday
          ? `${graphReadoutDate.format(value)} · ${sessionTime.format(value)} ET`
          : graphReadoutDate.format(value)
      },
      yAxis: {
        ticks: 5,
        includeZero: !isValueView && !intraday,
        formatTick: view.formatValue,
        formatValue: view.formatValue
      },
      emptyMessage: historicalData.length && !data.length
        ? 'Enter an investment to see percentage gains.'
        : state.logs.length ? 'Historic prices are unavailable for this portfolio.' : 'Add an investment log to see your portfolio value over time.',
      series
    };
    if (portfolioGraph) portfolioGraph.update(config);
    else {
      portfolioGraph = new window.SiteGraph(els.graph, config);
      els.graph.addEventListener('sitegraphchange', (event) => {
        const graphPoint = event.detail.points.find((item) => item.series === state.graphView)?.point;
        renderGraphDetail(graphPoint);
      });
      renderGraphDetail(data[data.length - 1]);
    }
    if (!graphViewButton) {
      graphViewButton = document.createElement('button');
      graphViewButton.type = 'button';
      graphViewButton.id = 'portfolio-graph-view';
      graphViewButton.className = 'portfolio-graph-view-select';
      window.SiteDropdown.setup(graphViewButton, 'Portfolio graph view', Object.entries(graphViews), state.graphView, (value) => {
        state.graphView = value;
        renderGraph();
      });
    }
    els.graph.querySelector('.site-graph-title').replaceChildren(graphViewButton);
    if (restoreViewFocus) graphViewButton.focus({ preventScroll: true });
    // Wait for the graph's initial ResizeObserver draw. Axes and the readout
    // stay visible; only the history is revealed from earlier to later dates.
    graphMotionFrame = window.requestAnimationFrame(() => {
      graphMotionFrame = window.requestAnimationFrame(() => {
        const history = els.graph.querySelector('.site-graph-series-root');
        if (!history || !data.length) return;
        graphMotion = animateFeedback(history, reducedMotion.matches
          ? [{ opacity: 0.75 }, { opacity: 1 }]
          : [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }],
        reducedMotion.matches ? 100 : 560);
      });
    });
  }

  function costBasisForLogs(logs) {
    return logs.reduce((sum, log) => sum + Number(log.total_purchase_amount), 0);
  }

  function moneyInvestedForLogs(logs) {
    return logs.reduce((sum, log) => {
      if (log.entry_type === 'reinvested_dividend') return sum;
      return sum + Number(log.total_purchase_amount);
    }, 0);
  }

  function startingPriceForPeriod(item, startKey, startingShares) {
    const historicalClose = historicalCloseAtOrBefore(item.stock.symbol, startKey);
    if (historicalClose !== null) return historicalClose;
    if (startingShares <= 0) return 0;

    const earlierLogs = item.stockLogs.filter((log) => logIsBefore(log, startKey));
    const earlierCostBasis = costBasisForLogs(earlierLogs);
    return earlierCostBasis > 0 ? earlierCostBasis / startingShares : item.avgPrice;
  }

  function metricsForStock(stock) {
    const stockLogs = state.logs.filter((log) => log.stock_id === stock.id);
    const moneyInvested = moneyInvestedForLogs(stockLogs);
    const shares = stockLogs.reduce((sum, log) => sum + sharesForLog(log), 0);
    const costBasis = costBasisForLogs(stockLogs);
    const avgPrice = shares > 0 ? costBasis / shares : 0;
    const currentPrice = Number(state.quotes[stock.symbol]?.price || 0);
    const totalValue = shares * currentPrice;
    const gain = totalValue - moneyInvested;
    const gainPercent = moneyInvested > 0 ? (gain / moneyInvested) * 100 : null;
    return { stockLogs, costBasis, moneyInvested, shares, avgPrice, currentPrice, totalValue, gain, gainPercent };
  }

  function gainClass(value) {
    if (value > 0) return 'portfolio-positive';
    if (value < 0) return 'portfolio-negative';
    return '';
  }

  function performanceForStock(item) {
    const period = periods[state.performancePeriod] || periods.all;
    if (state.performancePeriod === 'all') {
      return {
        gain: item.gain,
        gainPercent: item.gainPercent,
        basis: item.moneyInvested,
        available: true
      };
    }

    const history = state.quotes[item.stock.symbol]?.history;
    const session = state.performancePeriod === 'day' && history?.at(-1)?.date;
    const startKey = session || dateKey(period.startDate());
    const startingShares = item.stockLogs
      .filter((log) => logIsBefore(log, startKey))
      .reduce((sum, log) => sum + sharesForLog(log), 0);
    const newExternalInvestment = item.stockLogs
      .filter((log) => logIsOnOrAfter(log, startKey) && log.entry_type !== 'reinvested_dividend')
      .reduce((sum, log) => sum + Number(log.total_purchase_amount), 0);
    const startPrice = session && history.length > 1
      ? history.at(-2).close
      : startingPriceForPeriod(item, startKey, startingShares);

    const startingValue = startingShares * startPrice;
    const basis = startingValue + newExternalInvestment;
    const gain = item.totalValue - startingValue - newExternalInvestment;
    const gainPercent = basis > 0 ? (gain / basis) * 100 : 0;

    return {
      gain,
      gainPercent,
      basis,
      available: true
    };
  }

  function formatPerformanceAmount(item) {
    if (!item.performance.available) return 'Unavailable';
    return money.format(item.performance.gain);
  }

  function formatPerformancePercent(item) {
    if (!item.performance.available) return 'Unavailable';
    if (item.performance.gainPercent === null) return '—';
    return `${item.performance.gainPercent.toFixed(2)}%`;
  }

  function renderPeriodLabels() {
    const period = periods[state.performancePeriod] || periods.all;
    els.summaryGainLabel.textContent = period.gainLabel;
    els.summaryPercentLabel.textContent = period.percentLabel;
    els.tableGainHeading.textContent = period.tableGainLabel;
    els.tablePercentHeading.textContent = period.tablePercentLabel;
  }

  function renderSummary(allMetrics) {
    const totals = allMetrics.reduce((acc, item) => {
      acc.cost += item.moneyInvested;
      acc.value += item.totalValue;
      if (item.performance.available) {
        acc.performanceGain += item.performance.gain;
        acc.performanceBasis += item.performance.basis;
      } else {
        acc.performanceAvailable = false;
      }
      return acc;
    }, { cost: 0, value: 0, performanceGain: 0, performanceBasis: 0, performanceAvailable: true });
    const percent = totals.performanceBasis > 0 ? (totals.performanceGain / totals.performanceBasis) * 100 : 0;

    updateSummaryValue(els.summaryValue, money.format(totals.value));
    updateSummaryValue(els.summaryCost, money.format(totals.cost));
    updateSummaryValue(els.summaryGain, totals.performanceAvailable ? money.format(totals.performanceGain) : 'Unavailable');
    updateSummaryValue(els.summaryPercent, totals.performanceAvailable && totals.performanceBasis > 0 ? `${percent.toFixed(2)}%` : '—');
    els.summaryGain.className = totals.performanceAvailable ? gainClass(totals.performanceGain) : '';
    els.summaryPercent.className = totals.performanceAvailable ? gainClass(percent) : '';
  }

  function renderStockOptions() {
    els.logStock.innerHTML = state.stocks
      .map((stock) => `<option value="${escapeHtml(stock.id)}">${escapeHtml(stock.symbol)}</option>`)
      .join('');
    syncSubmitButton(els.logForm);
  }

  function renderTable() {
    const allMetrics = state.stocks
      .map((stock) => ({ stock, ...metricsForStock(stock) }))
      .map((item) => ({ ...item, performance: performanceForStock(item) }));
    renderPeriodLabels();
    renderSummary(allMetrics);

    if (state.stocks.length === 0) {
      els.rows.innerHTML = '<tr class="portfolio-empty-row"><td colspan="9">No stocks yet. Add a stock to begin tracking purchases and performance.</td></tr>';
      return;
    }

    els.rows.innerHTML = allMetrics.map((item) => `
      <tr>
        <td>
          <span class="portfolio-symbol">${escapeHtml(item.stock.symbol)}</span>
          <span class="portfolio-name">${escapeHtml(item.stock.name || 'No name saved')}</span>
          <details class="portfolio-holding-details">
            <summary>Details</summary>
            <div>Reinvested dividends ${money.format(item.costBasis - item.moneyInvested)}</div>
            <div>Cost basis ${money.format(item.costBasis)}</div>
            <div>Unrealized gain ${item.currentPrice ? money.format(item.totalValue - item.costBasis) : 'Unavailable'}
              ${item.currentPrice && item.costBasis > 0 ? `(${((item.totalValue / item.costBasis - 1) * 100).toFixed(2)}%)` : ''}
            </div>
          </details>
        </td>
        <td>${number.format(item.shares)}</td>
        <td>${money.format(item.avgPrice)}</td>
        <td>${item.currentPrice ? money.format(item.currentPrice) : 'Unavailable'}</td>
        <td>${money.format(item.moneyInvested)}</td>
        <td>${money.format(item.totalValue)}</td>
        <td class="${item.performance.available ? gainClass(item.performance.gain) : ''}">${formatPerformanceAmount(item)}</td>
        <td class="${item.performance.available ? gainClass(item.performance.gainPercent) : ''}">${formatPerformancePercent(item)}</td>
        <td><button class="portfolio-action" type="button" data-delete-stock="${escapeHtml(item.stock.id)}">Delete</button></td>
      </tr>
    `).join('');
  }

  function renderLogs() {
    const byStock = new Map(state.stocks.map((stock) => [stock.id, stock]));
    if (state.logs.length === 0) {
      els.logs.innerHTML = '<p class="portfolio-status">No logs yet.</p>';
      return;
    }

    els.logs.innerHTML = state.logs.map((log) => {
      const stock = byStock.get(log.stock_id);
      const shares = sharesForLog(log);
      const type = log.entry_type === 'reinvested_dividend' ? 'Reinvested dividend' : 'Additional investment';
      return `
        <article class="portfolio-log">
          <div class="portfolio-log-head">
            <strong>${escapeHtml(stock?.symbol || 'Deleted stock')} - ${type}</strong>
            <button class="portfolio-action" type="button" data-delete-log="${escapeHtml(log.id)}">Delete</button>
          </div>
          <p>${logDate.format(new Date(`${escapeHtml(log.logged_at)}T00:00:00Z`))}: ${money.format(Number(log.total_purchase_amount))} at ${money.format(Number(log.purchase_price))} per share, ${number.format(shares)} shares.</p>
        </article>
      `;
    }).join('');
  }

  function render() {
    renderStockOptions();
    renderTable();
    renderGraph();
    renderLogs();
  }

  async function loadPortfolio(successMessage = '') {
    setStatus('Loading portfolio...');
    const data = await api('list');
    state.stocks = data.stocks || [];
    state.logs = data.logs || [];
    state.quotes = data.quotes || {};
    state.intraday = null;
    loadIntraday();
    render();
    setStatus(successMessage || `Updated ${new Date().toLocaleTimeString()}.`);
  }

  const logDateInput = window.CalculatorDates.bindInput(els.logDate, {
    allowFuture: false,
    onEdit: () => syncSubmitButton(els.logForm)
  });
  [els.stockForm, els.logForm].forEach(watchFormCompletion);

  window.SiteDropdown.setup(els.performancePeriod, 'Performance period', Object.entries(periods), state.performancePeriod, (value) => {
    state.performancePeriod = value;
    loadIntraday();
    renderTable();
    renderGraph();
    setStatus(`Showing ${periods[state.performancePeriod].label.toLowerCase()} performance.`);
  });

  els.lockButton.addEventListener('click', async () => {
    if (els.lockButton.disabled) return;
    els.lockButton.disabled = true;
    els.lockButton.classList.add('is-locking');
    els.lockButton.setAttribute('aria-busy', 'true');
    app.classList.add('is-locking');
    await Promise.all([
      window.PersonalAuth.signOut().catch(() => {}),
      new Promise((resolve) => window.setTimeout(resolve, lockMotionDelay()))
    ]);
    closeDialog(els.stockDialog);
    closeDialog(els.logDialog);
    els.workspace.hidden = true;
    redirectToPersonal();
  });

  els.openStockDialog.addEventListener('click', () => {
    syncSubmitButton(els.stockForm);
    openDialog(els.stockDialog);
    document.getElementById('stock-symbol').focus();
  });

  els.openLogDialog.addEventListener('click', () => {
    if (state.stocks.length === 0) {
      setStatus('Add a stock before adding a log.', true);
      openDialog(els.stockDialog);
      document.getElementById('stock-symbol').focus();
      return;
    }
    syncSubmitButton(els.logForm);
    openDialog(els.logDialog);
    els.logStock.focus();
  });

  document.querySelectorAll('[data-close-dialog]').forEach((button) => {
    button.addEventListener('click', () => {
      closeDialog(button.closest('dialog'));
    });
  });

  [els.stockDialog, els.logDialog].forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        closeDialog(dialog);
      }
    });
  });

  els.stockForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!formIsComplete(els.stockForm)) {
      syncSubmitButton(els.stockForm);
      return;
    }
    const form = new FormData(els.stockForm);
    const submitButton = els.stockForm.querySelector('button[type="submit"]');
    const symbol = String(form.get('symbol')).trim().toUpperCase();
    const name = String(form.get('name')).trim();
    setButtonLoading(submitButton, true, 'Adding...');
    setStatus('');
    try {
      await api('addStock', { symbol, name });
      els.stockForm.reset();
      closeDialog(els.stockDialog);
      await loadPortfolio('Stock added.');
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      setButtonLoading(submitButton, false);
    }
  });

  els.logForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!logDateInput.toISO() || !formIsComplete(els.logForm)) {
      syncSubmitButton(els.logForm);
      return;
    }
    const form = new FormData(els.logForm);
    const submitButton = els.logForm.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, true, 'Adding...');
    setStatus('');
    try {
      await api('addLog', {
        stock_id: form.get('stock_id'),
        logged_at: logDateInput.toISO(),
        entry_type: form.get('entry_type'),
        purchase_price: Number(form.get('purchase_price')),
        total_purchase_amount: Number(form.get('total_purchase_amount'))
      });
      els.logForm.reset();
      logDateInput.reset();
      closeDialog(els.logDialog);
      await loadPortfolio('Investment log added.');
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      setButtonLoading(submitButton, false);
    }
  });

  document.addEventListener('click', async (event) => {
    const stockButton = event.target.closest('[data-delete-stock]');
    const logButton = event.target.closest('[data-delete-log]');
    const stockId = stockButton?.dataset.deleteStock;
    const logId = logButton?.dataset.deleteLog;
    try {
      if (stockId && confirm('Delete this stock and all of its logs?')) {
        setButtonLoading(stockButton, true, 'Deleting...');
        setStatus('');
        await api('deleteStock', { id: stockId });
        await loadPortfolio('Stock and its logs deleted.');
      }
      if (logId && confirm('Delete this log?')) {
        setButtonLoading(logButton, true, 'Deleting...');
        setStatus('');
        await api('deleteLog', { id: logId });
        await loadPortfolio('Investment log deleted.');
      }
    } catch (error) {
      setStatus(error.message, true);
      setButtonLoading(stockButton, false);
      setButtonLoading(logButton, false);
    }
  });

  async function boot() {
    try {
      if (!await hasSession()) {
        redirectToPersonal();
        return;
      }

      els.workspace.hidden = false;
      await loadPortfolio();
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        await window.PersonalAuth.signOut().catch(() => {});
        redirectToPersonal();
        return;
      }
      setStatus(error instanceof Error ? error.message : 'The portfolio request failed.', true);
    }
  }

  boot();
})();
