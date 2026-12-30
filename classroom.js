'use strict';

// Keep projection and individual rehearsal separate from the pair's work.
const practice = document.getElementById('practice');
const sendExample = document.getElementById('practice-send');
const receiveExample = document.getElementById('practice-receive');
const feedback = document.getElementById('practice-feedback');
const nextExample = document.getElementById('practice-next');
const finish = document.getElementById('finish');
const projection = document.getElementById('projection');
const options = practice.querySelectorAll('.practice-options button');

function setProjection(enabled) {
    practice.classList.toggle('projected', enabled);
    document.getElementById('view-mode').textContent = enabled ? '投影表示' : '個人練習';
    projection.querySelector('span').textContent = enabled ? '個人表示に戻す' : '投影用に拡大';
}
projection.addEventListener('click', () => setProjection(!practice.classList.contains('projected')));

// Keyboard focus moves to the next action. Keep the chosen field identifiable on its own.
function showChoice(choice) {
    for (const option of options) option.setAttribute('aria-pressed', String(option === choice));
}
showChoice();

function bindClassroomDialog(dialog, openers, cancel, prepare) {
    for (const button of openers) {
        button.addEventListener('click', () => {
            // Let the dialog restore focus natively, including after a pointer click in Safari.
            // A second focus() in the queued close event can undo the next Tab.
            button.focus({preventScroll:true});
            prepare?.();
            dialog.showModal();
        });
    }
    dialog.addEventListener('keydown', event => event.stopPropagation());
    cancel.addEventListener('click', () => dialog.close());
}

bindClassroomDialog(practice, [document.getElementById('practice-open')], document.getElementById('practice-close'), resetPractice);
bindClassroomDialog(finish, document.querySelectorAll('[data-finish]'), document.getElementById('finish-cancel'));
bindClassroomDialog(document.getElementById('terms'), document.querySelectorAll('[aria-controls="terms"]'),
    document.getElementById('terms-close'));

const responses = {
    'practice-message': '元の文は答え合わせまで手元に残します。もう一度選びましょう。',
    'practice-current': '今回の暗号文だけを渡します。次は受信者の番です。',
    'practice-old': '前回の表示です。最後の２桁をもう一度見比べましょう。',
    'practice-new': '届いた数字と同じです。読めた文を送信者と答え合わせします。'
};
for (const [id, response] of Object.entries(responses)) {
    document.getElementById(id).addEventListener('click', event => {
        showChoice(event.currentTarget);
        feedback.textContent = response;
        nextExample.hidden = id !== 'practice-current';
        const target = !nextExample.hidden && nextExample.offsetHeight + feedback.offsetHeight < practice.clientHeight
            ? nextExample : feedback;
        target.scrollIntoView({ block: 'nearest' });
    });
}

nextExample.addEventListener('click', () => {
    showChoice();
    sendExample.hidden = true;
    receiveExample.hidden = false;
    feedback.textContent = '';
    nextExample.hidden = true;
    document.getElementById('practice-receive-title').focus();
});
// Reopening can precede the previous close event. Always start in individual view.
function resetPractice() {
    setProjection(false);
    showChoice();
    sendExample.hidden = false;
    receiveExample.hidden = true;
    feedback.textContent = '';
    nextExample.hidden = true;
    practice.scrollTop = 0;
}

document.getElementById('finish-confirm').addEventListener('click', () => {
    // Start a fresh document without adding a history entry for the previous turn.
    window.scrollTo(0, 0);
    window.location.replace(window.location.pathname);
});
