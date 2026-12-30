// The mountain cold (items/catalog/exposure.ts): a small frosted bar under the
// stamina bar, shown only while the cold has hold of you, with an arrow for
// which way it is going (closing in, or letting go by a fire).

export class ColdMeter {
  private el = document.createElement('div');
  private fill = document.createElement('i');
  private arrow = document.createElement('b');
  private shown = false;
  private last = '';

  constructor() {
    this.el.className = 'cold-meter';
    const label = document.createElement('span');
    label.textContent = 'Cold';
    const bar = document.createElement('span');
    bar.append(this.fill);
    this.el.append(label, bar, this.arrow);
    document.body.append(this.el);
  }

  update(cold: number, rate: number) {
    const show = cold > 0.02;
    if (show !== this.shown) {
      this.shown = show;
      this.el.style.display = show ? 'flex' : 'none';
    }
    if (!show) return;
    const key = `${Math.round(cold * 100)}|${Math.sign(Math.round(rate * 1e4))}`;
    if (key === this.last) return;
    this.last = key;
    this.fill.style.width = `${Math.round(cold * 100)}%`;
    this.arrow.textContent = rate > 0.0005 ? '▼' : rate < -0.0005 ? '▲' : '';
    this.arrow.style.color = rate > 0 ? '#9ad0ff' : '#ffb070';
  }
}
