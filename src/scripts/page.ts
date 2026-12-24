// Copy buttons and the recording player. Without this file the code can be selected by hand and each
// recording opens as a plain file.

document.addEventListener('click', async (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-copy]');
  if (!button) return;
  const label = button.querySelector('span')!;
  const before = label.textContent;
  const source = document.querySelector(button.dataset.copy!)!;
  const parts = [...(source.matches('pre') ? [source] : source.querySelectorAll('pre'))];
  try {
    await navigator.clipboard.writeText(`${parts.map((pre) => pre.textContent!.trimEnd()).join('\n\n')}\n`);
    label.textContent = 'Copied';
  } catch {
    getSelection()!.selectAllChildren(source);
    label.textContent = 'Selected';
  }
  button.disabled = true;
  setTimeout(() => {
    label.textContent = before;
    button.disabled = false;
  }, 1600);
});

const player = document.querySelector<HTMLElement>('[data-player]');
player?.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('[data-recording]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  const video = player.querySelector<HTMLVideoElement>('[data-video]')!;
  const { recording, width, height, alt } = link.dataset;
  player.querySelector('[aria-current]')?.removeAttribute('aria-current');
  link.setAttribute('aria-current', 'true');
  video.width = Number(width);
  video.height = Number(height);
  video.poster = `/demos/${recording}.webp`;
  video.setAttribute('aria-label', alt!);
  video.src = link.href;
  void video.play();
  video.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
});
