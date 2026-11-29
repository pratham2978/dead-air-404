export const MORSE_TABLE = Object.freeze({
  '.-': 'A',
  '-...': 'B',
  '-.-.': 'C',
  '-..': 'D',
  '.': 'E',
  '..-.': 'F',
  '--.': 'G',
  '....': 'H',
  '..': 'I',
  '.---': 'J',
  '-.-': 'K',
  '.-..': 'L',
  '--': 'M',
  '-.': 'N',
  '---': 'O',
  '.--.': 'P',
  '--.-': 'Q',
  '.-.': 'R',
  '...': 'S',
  '-': 'T',
  '..-': 'U',
  '...-': 'V',
  '.--': 'W',
  '-..-': 'X',
  '-.--': 'Y',
  '--..': 'Z',
  '-----': '0',
  '.----': '1',
  '..---': '2',
  '...--': '3',
  '....-': '4',
  '.....': '5',
  '-....': '6',
  '--...': '7',
  '---..': '8',
  '----.': '9',
});

export const DOT_THRESHOLD_MS = 200;
export const LETTER_GAP_MS = 600;
export const WORD_GAP_MS = 1400;

export function decodeMorseToken(token) {
  return MORSE_TABLE[token] || '?';
}

export function decodeMorseSequence(sequence) {
  return String(sequence || '')
    .trim()
    .split(/\s*\/\s*/)
    .filter(Boolean)
    .map((word) => word.trim().split(/\s+/).map(decodeMorseToken).join(''))
    .join(' ');
}

export class MorseController {
  constructor({
    panelEl,
    keyBtn,
    clearBtn,
    tapeEl,
    decodedEl,
    liveEl,
    secretEl,
    lampEl,
    paperStripEl,
    audio,
    onUnlock,
  }) {
    this.panelEl = panelEl;
    this.keyBtn = keyBtn;
    this.clearBtn = clearBtn;
    this.tapeEl = tapeEl;
    this.decodedEl = decodedEl;
    this.liveEl = liveEl;
    this.secretEl = secretEl;
    this.lampEl = lampEl;
    this.paperStripEl = paperStripEl;
    this.audio = audio;
    this.onUnlock = onUnlock;

    this.isDown = false;
    this.downTime = 0;
    this.currentSymbol = '';
    this.tapeHistory = [];
    this.decodedText = '';
    this.letterTimer = null;
    this.wordTimer = null;
    this.unlocked = false;

    this.bind();
  }

  bind() {
    if (!this.panelEl || !this.keyBtn) return;

    const pressStart = () => {
      if (this.isDown) return;
      this.isDown = true;
      this.downTime = performance.now();
      window.clearTimeout(this.letterTimer);
      window.clearTimeout(this.wordTimer);
      this.keyBtn.classList.add('is-active');
      if (this.lampEl) this.lampEl.classList.add('is-lit');
      this.audio?.setKeyDown(true);
    };

    const pressEnd = () => {
      if (!this.isDown) return;
      this.isDown = false;
      this.keyBtn.classList.remove('is-active');
      if (this.lampEl) this.lampEl.classList.remove('is-lit');
      this.audio?.setKeyDown(false);

      const elapsed = performance.now() - this.downTime;
      const symbol = elapsed < DOT_THRESHOLD_MS ? '.' : '-';
      this.currentSymbol += symbol;
      this.renderTape();

      this.letterTimer = window.setTimeout(() => this.commitLetter(), LETTER_GAP_MS);
      this.wordTimer = window.setTimeout(() => this.commitWordGap(), WORD_GAP_MS);
    };

    this.keyBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.keyBtn.focus();
      try {
        this.keyBtn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture unavailable
      }
      pressStart();
    });

    this.keyBtn.addEventListener('pointerup', pressEnd);
    this.keyBtn.addEventListener('pointercancel', pressEnd);
    this.keyBtn.addEventListener('blur', pressEnd);
    window.addEventListener('blur', pressEnd);

    // Space key ONLY acts as Morse key when the KEY button or Morse panel itself has focus
    this.panelEl.addEventListener('keydown', (e) => {
      const isMorseTarget = e.target === this.keyBtn || e.target === this.panelEl;
      if (!isMorseTarget) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) {
          pressStart();
        }
      }
    });

    this.panelEl.addEventListener('keyup', (e) => {
      const isMorseTarget = e.target === this.keyBtn || e.target === this.panelEl;
      if (!isMorseTarget) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        pressEnd();
      }
    });

    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', () => this.clear());
    }
  }

  commitLetter() {
    if (!this.currentSymbol) return;
    const ch = decodeMorseToken(this.currentSymbol);
    this.tapeHistory.push(this.currentSymbol);
    this.currentSymbol = '';
    this.decodedText += ch;
    this.audio?.playTapeAdvance();
    this.renderTape();

    if (this.liveEl) {
      this.liveEl.textContent = `Morse letter ${ch}. Decoded ${this.decodedText}`;
    }

    const compact = this.decodedText.replace(/\s+/g, '');
    if (!this.unlocked && (compact.endsWith('HOME') || compact.endsWith('SOS'))) {
      this.unlocked = true;
      if (this.secretEl) this.secretEl.hidden = false;
      if (this.liveEl) {
        this.liveEl.textContent = `Signal ${compact.endsWith('HOME') ? 'HOME' : 'SOS'} received. Way home operator log unlocked.`;
      }
      this.onUnlock?.(compact.endsWith('HOME') ? 'HOME' : 'SOS');
    }
  }

  commitWordGap() {
    if (this.decodedText && !this.decodedText.endsWith(' ')) {
      this.tapeHistory.push('/');
      this.decodedText += ' ';
      this.renderTape();
    }
  }

  renderTape() {
    if (this.tapeEl) {
      const all = [...this.tapeHistory, this.currentSymbol].filter(Boolean).join(' ');
      this.tapeEl.textContent = all || '—';
    }
    if (this.decodedEl) {
      this.decodedEl.textContent = this.decodedText.trim() || '—';
    }
    if (this.paperStripEl) {
      const printed = this.decodedText.trim();
      this.paperStripEl.textContent = printed || 'READY';
      const shiftPx = Math.min(28, printed.length * 4);
      this.paperStripEl.style.transform = `translate3d(${shiftPx}px, 0, 0)`;
    }
  }

  clear() {
    window.clearTimeout(this.letterTimer);
    window.clearTimeout(this.wordTimer);
    this.isDown = false;
    this.currentSymbol = '';
    this.tapeHistory = [];
    this.decodedText = '';
    this.keyBtn?.classList.remove('is-active');
    if (this.lampEl) this.lampEl.classList.remove('is-lit');
    this.audio?.setKeyDown(false);
    this.renderTape();
    if (this.liveEl) {
      this.liveEl.textContent = 'Morse buffer cleared.';
    }
  }
}
