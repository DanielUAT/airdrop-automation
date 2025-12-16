// src/ui/selectors/metamask_portfolio_swap.js
// MetaMask Portfolio (Windows/Chrome) — selector strategy:
// 1) Prefer role-based selectors (stable across UI updates)
// 2) Fall back to data-testid if present
// 3) Fall back to minimal CSS for inputs

export const MMSWAP = {
  // Connection / account
  connectButton: () => ({ role: "button", name: /connect/i }),
  connectedIndicator: () => ({ text: /connected|account|wallet/i }), // loose check

  // Main actions
  swapButton: () => ({ role: "button", name: /^swap$/i }),
  reviewSwapButton: () => ({ role: "button", name: /review swap|review/i }),

  // Amount input:
  // MM Portfolio swap commonly has one primary numeric input for "You pay"/"From"
  // We use a layered strategy to find it safely.
  amountInputCandidates: [
    // Most stable first:
    { css: 'input[inputmode="decimal"]' },
    { css: 'input[type="text"][inputmode="decimal"]' },
    { css: 'input[type="number"]' },

    // Sometimes it’s a text input with numeric restrictions
    { css: 'input[type="text"]' }
  ],

  // Transaction link (if shown in UI after submission)
  explorerTxLink: [
    'a[href*="etherscan.io/tx/"]',
    'a[href*="arbiscan.io/tx/"]',
    'a[href*="basescan.org/tx/"]',
    'a[href*="/tx/0x"]'
  ],

  // Optional popups/banners
  closeModalButtons: [
    { role: "button", name: /close|dismiss|got it|okay/i },
    { css: 'button[aria-label="Close"]' }
  ]
};
