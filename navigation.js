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

// WebKit can scroll the page instead of the focused text. Keep selection shortcuts native.
function scrollResult(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const text = event.currentTarget;
    const line = parseFloat(getComputedStyle(text).lineHeight);
    const before = text.scrollTop;
    text.scrollTop += event.key === 'ArrowDown' ? line : -line;
    if (text.scrollTop !== before) event.preventDefault();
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
let pausedStep;

// Clearing one field should not hide the way back to the other draft or its undo button.
function remainingMessageStep() {
    for (const field of document.querySelectorAll('#plaintext, #ciphertext')) {
        const panel = field.closest('.tab-pane');
        if (field.value.trim() || panel.querySelector('.undo:not([hidden])')) return panel.id;
    }
}

// The same field guidance applies to a click, Enter and the execution shortcut.
function bindPracticeAction(step, run) {
    const panel = document.getElementById(step);
    const fields = panel.querySelectorAll('[data-empty]');
    const message = panel.querySelector('#plaintext, #ciphertext');
    const result = panel.querySelector('#encrypted-result, #decrypted-result');
    const undo = document.createElement('button');
    undo.id = 'undo-' + step;
    undo.type = 'button';
    undo.className = 'clear undo';
    undo.textContent = step === 'encrypt' ? '平文を戻す' : '暗号文を戻す';
    undo.hidden = true;
    let discarded = '';
    function forgetMessage() {
        discarded = '';
        undo.hidden = true;
    }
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
    notes.get(message).after(undo);

    function resetNote(field) {
        field.removeAttribute('aria-invalid');
        notes.get(field).textContent = '';
    }
    panel.addEventListener('input', event => {
        result.replaceChildren();
        if (event.target === message) {
            forgetMessage();
            if (message.value.trim()) pausedStep = step;
            else if (pausedStep === step) pausedStep = remainingMessageStep();
        }
        if (notes.has(event.target)) resetNote(event.target);
        if (!message.value.trim()) panel.querySelector('#plaintext-result')?.replaceChildren();
    });
    panel.querySelector('[data-sample]').addEventListener('click', () => {
        forgetMessage();
        pausedStep = step;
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
        const previous = message.value || discarded;
        clearMessage();
        discarded = previous;
        undo.hidden = !discarded;
        if (discarded) pausedStep = step;
        notes.get(message).textContent = '文と結果を消しました。数値欄はそのままです。';
        message.focus();
    });
    undo.addEventListener('click', () => {
        if (!discarded || message.value) return;
        message.value = discarded;
        message.dispatchEvent(new Event('input', { bubbles: true }));
        notes.get(message).textContent = '文を戻しました。結果はもう一度確かめてください。';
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
    // Keep short messages out of the Tab sequence. A longer one can be scrolled by keyboard.
    const overflow = new ResizeObserver(entries => {
        for (const {target} of entries) {
            target.tabIndex = target.scrollHeight > target.clientHeight ? 0 : -1;
        }
    });
    new MutationObserver(() => {
        overflow.disconnect();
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
        if (!display) return;
        pausedStep = panel.id;
        if (first) return;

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
        display.querySelector('h6')?.setAttribute('aria-level', '3');
        const content = display.querySelector(panel.id === 'encrypt' ? 'p' : 'h3');
        if (content) {
            content.tabIndex = -1;
            content.addEventListener('keydown', scrollResult);
            overflow.observe(content);
        }
        const target = display.querySelector('button') || display;
        target.focus({ preventScroll: true });
        display.scrollIntoView({ block: 'center' });
    }).observe(result, { childList: true, subtree: first });
}

// The length of the message and the user's text size both change the space needed
// for the manual action. Scroll the complete instructions into view after layout.
const recovery = document.getElementById('copy-recovery');
new MutationObserver(() => {
    if (selectCopy.hidden || !recovery.getClientRects().length || document.querySelector('dialog[open]')) return;
    const status = document.getElementById('copy-status');
    const selecting = document.activeElement === sentResult.querySelector('.key-display p');
    const target = selecting ? status : recovery;
    if (target.offsetHeight <= window.innerHeight) {
        target.scrollIntoView({ block: 'nearest' });
    } else if (!selecting) {
        selectCopy.scrollIntoView({ block: 'nearest' });
    }
}).observe(recovery, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });

selectCopy.addEventListener('click', () => {
    const text = sentResult.querySelector('.key-display p');
    if (!text) return;
    text.scrollTop = 0;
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
    const step = event.target.getAttribute('aria-controls');
    const destination = resumeStep || pausedStep;
    // Before a swap, keep a way back to the last task without assigning a role on a tab visit.
    if (!resumeStep) {
        roundGuide.hidden = step !== 'home' || !destination;
        if (roundGuide.hidden) return;
        const tab = document.getElementById(destination + '-tab');
        const canUndo = document.querySelector('#' + destination + ' .undo:not([hidden])');
        document.getElementById('round-role').textContent = '途中の手順　' + tab.querySelector('small').textContent
            + (canUndo ? '（文を戻せます）' : '');
        resumeTurn.hidden = false;
    } else {
        const sameRole = stepRoles[step] === stepRoles[resumeStep];
        if (sameRole) resumeStep = step;
        resumeTurn.hidden = sameRole;
    }
    const stepName = document.querySelector('#' + destination + '-tab span').textContent;
    resumeTurn.textContent = destination === 'encrypt' && !selectCopy.hidden ? '暗号文に戻る' : stepName + 'に戻る';
});
resumeTurn.addEventListener('click', () => {
    const step = resumeStep || pausedStep;
    document.getElementById(step + '-tab').click();
    if (step === 'encrypt' && !selectCopy.hidden) {
        selectCopy.focus();
    } else if (!resumeStep && step !== 'keygen') {
        const panel = document.getElementById(step);
        const target = panel.querySelector('.key-display button')
            || panel.querySelector('.key-display, .undo:not([hidden])')
            || panel.querySelector('#plaintext, #ciphertext');
        target.focus();
    }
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
