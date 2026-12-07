/* Trang offline tĩnh: không dùng inline event handler để CSP script-src 'self' hoạt động. */
document.getElementById('retry-button')?.addEventListener('click', () => {
  window.location.reload();
});
