import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { showToast } from './toast.ts';

/* toast The only export feedback that users can see, focus on validation:
 * 1) Containers are created only once and rebuilt after removal
 * 2) Messages are being heard HTML Conversion (avoiding session title injections) HTML)
 * 3) Automatically disappearing time and time DOM Cleaning */

function container(): HTMLElement | null {
  return document.getElementById('cgpt-toast-container');
}

function toasts(): HTMLElement[] {
  return [...(container()?.children ?? [])] as HTMLElement[];
}

describe('showToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('Create and insert containers toast', () => {
    showToast('Export complete');

    expect(container()).toBeTruthy();
    expect(toasts()).toHaveLength(1);
    expect(container()?.textContent).toContain('Export complete');
  });

  it('Repeated calls to same container', () => {
    showToast('One');
    showToast('Two');

    expect(document.querySelectorAll('#cgpt-toast-container')).toHaveLength(1);
    expect(toasts()).toHaveLength(2);
  });

  it('Recreate after the container has been removed externally', () => {
    showToast('One');
    container()?.remove();

    showToast('Two');

    expect(container()).toBeTruthy();
    expect(toasts()).toHaveLength(1);
  });

  it('Use different background colours by type', () => {
    showToast('Success', 'success');
    const successBg = toasts()[0].innerHTML;

    document.body.innerHTML = '';
    showToast('Failed', 'error');
    const errorBg = toasts()[0].innerHTML;

    expect(successBg).not.toBe(errorBg);
  });

  it('Default type is info', () => {
    showToast('Hint');
    const infoBg = toasts()[0].innerHTML;

    document.body.innerHTML = '';
    showToast('Hint', 'info');

    expect(toasts()[0].innerHTML).toBe(infoBg);
  });

  it('Message HTML It’s been converted to avoid the title injection', () => {
    showToast('<img src=x onerror="alert(1)">');

    expect(container()?.querySelector('img')).toBeNull();
    expect(container()?.textContent).toContain('<img src=x onerror="alert(1)">');
  });

  it('Message & and > They’re also being converted', () => {
    showToast('a & b > c');

    expect(container()?.textContent).toContain('a & b > c');
  });

  it('Befade to the post-Absort 3.5 Seconds fade, pass 200ms from DOM Remove', () => {
    showToast('Hint');
    const toast = toasts()[0];

    expect(toast.style.opacity).toBe('1');

    vi.advanceTimersByTime(3500);
    expect(toast.style.opacity).toBe('0');
    expect(toasts()).toHaveLength(1);

    vi.advanceTimersByTime(200);
    expect(toasts()).toHaveLength(0);
  });

  it('Multiple toast Default in right upper corner fixed container', () => {
    showToast('One');
    showToast('Two');

    expect(container()?.style.position).toBe('fixed');
    expect(toasts()).toHaveLength(2);
  });
});
