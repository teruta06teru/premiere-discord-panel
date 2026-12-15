(function (root) {
  function normalizeAddress(value) {
    const text = String(value).trim();
    if (!text) throw new Error('Webアドレスを入力してください');
    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text;
    // Keep credentials and executable/local schemes out of the browser toolbar.
    if (!/^https?:\/\/[^\s/?#@]+(?:[/?#][^\s]*)?$/i.test(candidate)) {
      throw new Error('http または https のWebアドレスを入力してください');
    }
    return candidate;
  }
  if (typeof module !== 'undefined') module.exports = { normalizeAddress };
  root.PanelNavigation = { normalizeAddress };
})(typeof globalThis !== 'undefined' ? globalThis : window);
