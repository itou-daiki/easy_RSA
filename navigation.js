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
function enableTableNavigation(region) {
    region.addEventListener('keydown', event => {
        if (event.target !== region || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        if (region.scrollWidth <= region.clientWidth) return;
        event.preventDefault();
        const columnWidth = region.querySelector('td').getBoundingClientRect().width;
        region.scrollLeft += event.key === 'ArrowRight' ? columnWidth : -columnWidth;
    });
}

for (const sample of document.querySelectorAll('[data-sample]')) {
    const panel = sample.closest('.tab-pane');
    const status = document.createElement('span');
    status.className = 'sample-status';
    status.setAttribute('role', 'status');
    sample.after(status);
    sample.addEventListener('click', () => panel.removeAttribute('data-intro'));
    panel.addEventListener('input', () => {
        status.textContent = '';
        panel.removeAttribute('data-intro');
    });
}

document.querySelectorAll('.pocketbell-table-container').forEach(enableTableNavigation);

// A role change clears both messages without moving focus through both fields.
const resetMessages = [];

// The same field guidance applies to a click, Enter and the execution shortcut.
function bindPracticeAction(step, run) {
    const panel = document.getElementById(step);
    const fields = panel.querySelectorAll('[data-empty]');
    const message = panel.querySelector('#plaintext, #ciphertext');
    const result = panel.querySelector('#encrypted-result, #decrypted-result');
    const notes = new Map();
    for (const field of fields) {
        const note = document.createElement('div');
        note.id = field.id + '-notice';
        note.className = 'field-notice';
        note.setAttribute('role', 'status');
        field.parentElement.append(note);
        field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), note.id].filter(Boolean).join(' '));
        notes.set(field, note);
    }

    function resetNote(field) {
        field.removeAttribute('aria-invalid');
        notes.get(field).textContent = '';
    }
    panel.addEventListener('input', event => {
        result.replaceChildren();
        if (notes.has(event.target)) resetNote(event.target);
        if (!message.value.trim()) panel.querySelector('#plaintext-result')?.replaceChildren();
    });
    panel.querySelector('[data-sample]').addEventListener('click', () => {
        result.replaceChildren();
        fields.forEach(resetNote);
    });
    function clearMessage() {
        message.value = '';
        message.dispatchEvent(new Event('input', { bubbles: true }));
    }
    resetMessages.push(() => {
        clearMessage();
        fields.forEach(resetNote);
    });
    document.getElementById('clear-' + step).addEventListener('click', () => {
        clearMessage();
        notes.get(message).textContent = '文と結果を消しました。数値欄はそのままです。';
        message.focus();
    });
    panel.querySelector('[data-run]').addEventListener('click', () => {
        fields.forEach(resetNote);
        for (const field of fields) {
            if (field.value.trim()) continue;
            field.setAttribute('aria-invalid', 'true');
            notes.get(field).textContent = field.dataset.empty;
            field.focus();
            field.scrollIntoView({ block: 'center' });
            return;
        }
        run();
    });
}

const sentResult = document.getElementById('encrypted-result');
const selectCopy = document.getElementById('select-copy');
// Use the presence of a displayed result, never its values, to show the handoff.
// The first screen fills its result in stages. The others replace the whole panel.
for (const result of [document.getElementById('keygen-result'), sentResult, document.getElementById('decrypted-result')]) {
    const panel = result.closest('.tab-pane');
    const handoff = panel.querySelector('.handoff');
    const notice = document.createElement('div');
    notice.className = 'visually-hidden';
    notice.setAttribute('role', 'status');
    result.before(notice);
    const first = panel.id === 'keygen';
    new MutationObserver(() => {
        if (result === sentResult) {
            document.getElementById('copy-status').textContent = '';
            selectCopy.hidden = true;
        }
        // An earlier result may still be on screen when the pair swaps roles.
        const display = first && result.querySelector('.previous-result') ? null : result.querySelector('.key-display');
        handoff.hidden = !display;
        const error = result.querySelector('.alert-danger, .alert-warning');
        if (first && panel.hasAttribute('data-intro') && error) return;
        notice.textContent = display
            ? '結果を表示しました。' + handoff.querySelector('h3').textContent
            : error?.textContent || '';
        if (first || !display) return;

        // A wide result should scroll independently of the message and next action.
        const table = result.querySelector('table');
        if (table) {
            const region = document.createElement('div');
            region.className = 'result-table';
            region.setAttribute('role', 'region');
            region.setAttribute('aria-label', '文字ごとの結果');
            table.replaceWith(region);
            region.append(table);
            region.tabIndex = 0;
            enableTableNavigation(region);
        }
        display.tabIndex = -1;
        display.setAttribute('role', 'group');
        display.setAttribute('aria-label', panel.id === 'encrypt' ? '受信者に渡す暗号文' : '復号されたメッセージ');
        const target = display.querySelector('button') || display;
        target.focus({ preventScroll: true });
        display.scrollIntoView({ block: 'center' });
    }).observe(result, { childList: true, subtree: first });
}

selectCopy.addEventListener('click', () => {
    const text = sentResult.querySelector('.key-display p');
    if (!text) return;
    text.tabIndex = -1;
    text.focus();
    text.scrollIntoView({ block: 'center' });
    const selection = window.getSelection();
    selection.selectAllChildren(text);
    document.getElementById('copy-status').textContent = '選択中に Ctrl＋C、⌘＋C または端末のメニューでコピーし、貼り付けた数字をこの画面と比べます。';
});

// A selection can disappear on tab changes. Never assume the clipboard has changed.
document.getElementById('encrypt-tab').addEventListener('hidden.bs.tab', () => {
    if (!selectCopy.hidden) {
        document.getElementById('copy-status').textContent = '必要なら「暗号文を選択」で選び直し、今回の数字をコピーしてください。';
    }
});

document.getElementById('received').addEventListener('click', () => document.getElementById('decrypt-tab').click());

// This device remembers its own role and last matching tab for this page visit.
const roundGuide = document.getElementById('round-guide');
const resumeTurn = document.getElementById('resume-turn');
const stepRoles = { keygen: '受信者', encrypt: '送信者', decrypt: '受信者' };
let round = 1;
let resumeStep;
tabs.addEventListener('show.bs.tab', event => {
    if (!resumeStep) return;
    const step = event.target.getAttribute('aria-controls');
    const sameRole = stepRoles[step] === stepRoles[resumeStep];
    if (sameRole) resumeStep = step;
    resumeTurn.hidden = sameRole;
    const stepName = document.querySelector('#' + resumeStep + '-tab span').textContent;
    resumeTurn.textContent = resumeStep === 'encrypt' && !selectCopy.hidden ? '暗号文に戻る' : stepName + 'に戻る';
});
resumeTurn.addEventListener('click', () => {
    document.getElementById(resumeStep + '-tab').click();
    if (resumeStep === 'encrypt' && !selectCopy.hidden) selectCopy.focus();
});

const swap = document.getElementById('swap');
let swapButton;
for (const button of document.querySelectorAll('[data-swap]')) {
    button.addEventListener('click', () => {
        swapButton = button;
        swap.showModal();
    });
}
swap.addEventListener('keydown', event => event.stopPropagation());
function cancelSwap(event) {
    event.preventDefault();
    swap.close();
    swapButton.focus();
}
swap.addEventListener('cancel', cancelSwap);
document.getElementById('swap-cancel').addEventListener('click', cancelSwap);
document.getElementById('swap-confirm').addEventListener('click', () => {
    swap.close();
    resetMessages.forEach(reset => reset());
    const firstStep = document.getElementById('keygen');
    firstStep.querySelector('.sample-status').textContent = '';
    if (!firstStep.querySelector('.handoff').hidden) {
        // Keep the old display intact. The label disappears with its result card.
        const label = document.createElement('p');
        label.className = 'previous-result';
        label.textContent = '交代前の表示は渡しません。';
        firstStep.querySelector('.key-display')?.before(label);
    }
    resumeStep = swapButton.dataset.swap;
    round += 1;
    document.getElementById('round-role').textContent = round + '回目の担当　' + stepRoles[resumeStep];
    roundGuide.hidden = false;
    for (const tab of tabs.querySelectorAll('[role="tab"]')) {
        const step = tab.getAttribute('aria-controls');
        tab.setAttribute('aria-describedby', step === 'home' ? 'round-role' : 'round-role ' + step + '-guide');
    }
    document.getElementById(resumeStep + '-tab').click();
});
