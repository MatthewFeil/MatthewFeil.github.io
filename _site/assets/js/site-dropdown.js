(() => {
  let nextId = 0;

  function setup(trigger, label, choices, selectedValue, onChange) {
    const native = trigger instanceof HTMLSelectElement;
    const id = trigger.id || `site-dropdown-${++nextId}`;
    let valueLabel;
    if (!native) {
      valueLabel = document.createElement('span');
      valueLabel.id = `${id}-value`;
      trigger.replaceChildren(valueLabel);
      trigger.classList.add('site-dropdown-trigger');
      trigger.setAttribute('role', 'combobox');
      trigger.setAttribute('aria-label', label);
      trigger.setAttribute('aria-describedby', valueLabel.id);
    }
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const menu = document.createElement('div');
    menu.className = 'site-dropdown-menu';
    menu.id = `${id}-options`;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', label);
    menu.hidden = true;
    const usePopover = native && typeof menu.showPopover === 'function';
    if (usePopover) menu.setAttribute('popover', 'manual');
    trigger.setAttribute('aria-controls', menu.id);
    const parent = trigger.closest('dialog, [popover], .transcribe-app') || document.body;
    parent.append(menu);

    let selectedIndex = native ? trigger.selectedIndex : choices.findIndex(([value]) => value === selectedValue);
    let activeIndex = -1;
    let typed = '';
    let lastTypedAt = 0;
    let options = [];

    function syncSelection() {
      if (valueLabel) valueLabel.textContent = choices[selectedIndex]?.[1].label || '';
      options.forEach((option, index) => option.setAttribute('aria-selected', String(index === selectedIndex)));
    }

    function rebuildOptions() {
      if (native) {
        choices = Array.from(trigger.options, option => [option.value, {
          label: option.label,
          disabled: option.disabled || Boolean(option.closest('optgroup:disabled'))
        }]);
        selectedIndex = trigger.selectedIndex;
      }
      menu.replaceChildren();
      activeIndex = -1;
      options = choices.map(([, choice], index) => {
        const option = document.createElement('div');
        option.className = 'site-dropdown-option';
        option.id = `${menu.id}-${index}`;
        option.setAttribute('role', 'option');
        if (choice.disabled) option.setAttribute('aria-disabled', 'true');
        option.textContent = choice.label;
        option.addEventListener('click', () => choose(index));
        menu.append(option);
        return option;
      });
      syncSelection();
    }

    function closeMenu() {
      if (usePopover && menu.matches(':popover-open')) menu.hidePopover();
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      trigger.removeAttribute('aria-activedescendant');
      options[activeIndex]?.removeAttribute('data-active');
    }

    function positionMenu() {
      if (menu.hidden) return;
      const rect = trigger.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      if (!trigger.isConnected || trigger.matches(':disabled') || rect.bottom <= 0 || rect.top >= viewportHeight) {
        closeMenu();
        return;
      }
      const gutter = 8;
      const gap = 4;
      const width = Math.min(Math.max(rect.width, 168), viewportWidth - gutter * 2);
      const spaceBelow = viewportHeight - rect.bottom - gap - gutter;
      const spaceAbove = rect.top - gap - gutter;
      menu.style.width = `${width}px`;
      menu.style.left = `${Math.max(gutter, Math.min(rect.left, viewportWidth - width - gutter))}px`;
      const openAbove = menu.scrollHeight > spaceBelow && spaceAbove > spaceBelow;
      menu.style.maxHeight = `${Math.max(0, openAbove ? spaceAbove : spaceBelow)}px`;
      const top = openAbove ? rect.top - gap - menu.getBoundingClientRect().height : rect.bottom + gap;
      menu.style.top = `${top}px`;
    }

    function setActive(index) {
      if (!options[index] || choices[index][1].disabled) return;
      options[activeIndex]?.removeAttribute('data-active');
      activeIndex = index;
      const option = options[activeIndex];
      option.setAttribute('data-active', 'true');
      trigger.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }

    function openMenu() {
      if (trigger.matches(':disabled')) return;
      rebuildOptions();
      if (!options.length) return;
      menu.hidden = false;
      if (usePopover) menu.showPopover();
      trigger.setAttribute('aria-expanded', 'true');
      positionMenu();
      trigger.focus({ preventScroll: true });
      setActive(choices[selectedIndex]?.[1].disabled || selectedIndex < 0
        ? choices.findIndex(([, choice]) => !choice.disabled) : selectedIndex);
      typed = '';
    }

    function choose(index) {
      if (!choices[index] || choices[index][1].disabled) return;
      const changed = selectedIndex !== index;
      selectedIndex = index;
      syncSelection();
      closeMenu();
      trigger.focus({ preventScroll: true });
      if (changed) {
        if (native) {
          trigger.selectedIndex = index;
          trigger.dispatchEvent(new Event('input', { bubbles: true }));
          trigger.dispatchEvent(new Event('change', { bubbles: true }));
        } else onChange(choices[index][0]);
      }
    }

    trigger.addEventListener('click', (event) => {
      if (native) event.preventDefault();
      if (menu.hidden) openMenu();
      else closeMenu();
    });
    if (native) {
      // Prevent the system picker; the select itself remains the form control.
      trigger.addEventListener('pointerdown', (event) => {
        if (event.button === 0) event.preventDefault();
      });
      trigger.addEventListener('change', closeMenu);
    }
    trigger.addEventListener('keydown', (event) => {
      const { key } = event;
      if (key === 'Tab') {
        closeMenu();
        return;
      }
      if (key === 'Escape' && !menu.hidden) {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
      } else if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
        event.preventDefault();
        event.stopPropagation();
        if (menu.hidden) openMenu();
        const enabled = choices.map(([, choice], index) => choice.disabled ? -1 : index).filter(index => index >= 0);
        const current = enabled.indexOf(activeIndex);
        if (key === 'Home') setActive(enabled[0]);
        else if (key === 'End') setActive(enabled.at(-1));
        else setActive(enabled[Math.max(0, Math.min(enabled.length - 1, current + (key === 'ArrowDown' ? 1 : -1)))]);
      } else if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        if (menu.hidden) openMenu();
        else choose(activeIndex);
      } else if (key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        if (menu.hidden) openMenu();
        typed = Date.now() - lastTypedAt < 700 ? typed + key.toLowerCase() : key.toLowerCase();
        lastTypedAt = Date.now();
        const index = choices.findIndex(([, choice]) => !choice.disabled && choice.label.toLowerCase().startsWith(typed));
        if (index !== -1) setActive(index);
      }
    });
    menu.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.target.closest('.site-dropdown-option')) event.preventDefault();
    });
    document.addEventListener('pointerdown', (event) => {
      if (!menu.hidden && !trigger.contains(event.target) && !menu.contains(event.target)) closeMenu();
    });
    document.addEventListener('focusin', (event) => {
      if (!menu.hidden && !trigger.contains(event.target) && !menu.contains(event.target)) closeMenu();
    });
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, { passive: true, capture: true });
    if (!native) syncSelection();
  }

  function selectLabel(select) {
    const label = select.labels?.[0];
    return select.getAttribute('aria-label') || label?.querySelector('span')?.textContent.trim()
      || Array.from(label?.childNodes || []).filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent.trim()).filter(Boolean).join(' ')
      || select.name || select.id || 'Options';
  }

  window.SiteDropdown = { setup };
  document.addEventListener('DOMContentLoaded', () => {
    if (CSS.supports('appearance', 'base-select') && CSS.supports('selector(::picker(select))')) {
      // Let Escape dismiss the native picker before enclosing dialogs or app panels.
      window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && document.querySelector('select:open')) event.stopImmediatePropagation();
      }, true);
      return;
    }
    document.querySelectorAll('select:not([multiple]):not([size]):not(.guide-stage select)').forEach(select => {
      setup(select, selectLabel(select), [], select.value);
    });
  });
})();
