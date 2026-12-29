'use strict';

// Keep keyboard navigation in the selected tab, including shortcut and role-button jumps.
const tabs = document.getElementById('mainTabs');
tabs.addEventListener('shown.bs.tab', event => event.target.focus());
tabs.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const options = tabs.querySelectorAll('[role="tab"]');
    const target = event.key === 'Home' ? options[0] : options[options.length - 1];
    target.click();
    target.focus();
});
document.querySelector('[data-go="encrypt"]').addEventListener('click', () => {
    document.getElementById('encrypt-tab').click();
});

const terms = document.getElementById('terms');
const openTerms = document.getElementById('terms-open');
openTerms.addEventListener('click', () => terms.showModal());
document.getElementById('terms-close').addEventListener('click', () => terms.close());
terms.addEventListener('close', () => openTerms.focus());
terms.addEventListener('keydown', event => event.stopPropagation());

// Some browsers scroll the page instead of the focused reference table.
for (const region of document.querySelectorAll('.pocketbell-table-container')) {
    region.addEventListener('keydown', event => {
        if (event.target !== region || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        if (region.scrollWidth <= region.clientWidth) return;
        event.preventDefault();
        const columnWidth = region.querySelector('td').getBoundingClientRect().width;
        region.scrollLeft += event.key === 'ArrowRight' ? columnWidth : -columnWidth;
    });
}
