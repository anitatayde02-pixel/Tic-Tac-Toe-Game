// ======= VARIABLES & ELEMENTS =======
const boxes = Array.from(document.querySelectorAll(".box"));
const resetBtn = document.getElementById("reset-btn");
const resetScoresBtn = document.getElementById("reset-scores");
const turnText = document.getElementById("turn-text");
const gameMsg = document.getElementById("game-msg");
const scoreXElem = document.getElementById("score-x");
const scoreOElem = document.getElementById("score-o");
const scoreDrawElem = document.getElementById("score-draw");
const enableAiCheckbox = document.getElementById("enable-ai");
const aiDifficultySelect = document.getElementById("ai-difficulty");
const darkToggle = document.getElementById("dark-toggle");
const boardEl = document.getElementById("board");

// Game state
let turnO = true; // true = O's turn, false = X's turn
let gameActive = true;
let scores = { X: 0, O: 0, Draw: 0 };
const winPatterns = [
  [0,1,2],[3,4,5],[6,7,8],
  [0,3,6],[1,4,7],[2,5,8],
  [0,4,8],[2,4,6]
];

// ======= SOUND via WebAudio (no external files) =======
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playTone(freq, duration = 120, type = 'sine', gain = 0.12){
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = gain;
  o.connect(g);
  g.connect(audioCtx.destination);
  o.start();
  setTimeout(()=>{ o.stop(); }, duration);
}
function playClick(){ playTone(880, 70, 'sine', 0.06); }
function playWin(){ playTone(520, 220, 'sawtooth', 0.16); setTimeout(()=>playTone(660,120,'sine',0.12),120); }
function playDraw(){ playTone(220, 200, 'sine', 0.14); }

// ======= UTILITIES =======
function updateTurnText(){
  if(!gameActive) {
    turnText.innerText = '';
    return;
  }
  turnText.innerText = turnO ? "O's turn" : "X's turn";
}
function getBoardState(){
  return boxes.map(b => b.innerText || '');
}
function setBoardState(arr){
  arr.forEach((v,i)=>{ boxes[i].innerText = v; boxes[i].disabled = !!v; });
}
function disableAll(){
  boxes.forEach(b => b.disabled = true);
}
function enableAll(){
  boxes.forEach(b => b.disabled = false);
}

// ======= SCORE PERSISTENCE =======
function loadScores(){
  try{
    const s = JSON.parse(localStorage.getItem('ttt_scores') || '{}');
    if(s && typeof s === 'object'){ scores = {...scores, ...s}; }
  }catch(e){}
  renderScores();
}
function saveScores(){
  localStorage.setItem('ttt_scores', JSON.stringify(scores));
}
function renderScores(){
  scoreXElem.innerText = scores.X;
  scoreOElem.innerText = scores.O;
  scoreDrawElem.innerText = scores.Draw;
}

// ======= GAME LOGIC =======
function checkWinner(){
  const board = getBoardState();
  for(const pattern of winPatterns){
    const [a,b,c] = pattern;
    if(board[a] && board[a] === board[b] && board[b] === board[c]){
      return { winner: board[a], pattern };
    }
  }
  if(board.every(x => x)) return { winner: null, pattern: null }; // draw
  return null; // game ongoing
}

function handleMove(index, byAi=false){
  if(!gameActive) return;
  if(boxes[index].innerText) return;

  // place symbol
  const symbol = turnO ? 'O' : 'X';
  boxes[index].innerText = symbol;

  // color it
  boxes[index].style.color = symbol === 'O' ? getComputedStyle(document.documentElement).getPropertyValue('--accent-o').trim() || '#ff595e' : getComputedStyle(document.documentElement).getPropertyValue('--accent-x').trim() || '#1982c4';
  boxes[index].disabled = true;

  playClick();

  // check winner/draw
  const res = checkWinner();
  if(res){
    gameActive = false;
    if(res.winner){
      showWinner(res.winner, res.pattern);
    } else {
      // draw
      gameMsg.innerText = "It's a draw!";
      playDraw();
      scores.Draw++;
      renderScores();
      saveScores();
    }
    return;
  }

  // toggle turn
  turnO = !turnO;
  updateTurnText();

  // If AI enabled and it's AI's turn - make move
  if(enableAiCheckbox.checked && !turnO && gameActive){ // AI plays X when turnO==false (so O is human here)
    // small delay to feel natural
    setTimeout(() => {
      computerMove();
    }, 300);
  }
}

// show winner with animation + colored winner line
function showWinner(winner, pattern){
  // highlight pattern boxes
  const color = winner === 'O' ? '#ff595e' : '#1982c4';
  pattern.forEach(i=>{
    const b = boxes[i];
    b.classList.add('winner');
    b.style.background = color;
    b.style.color = '#fff';
  });

  gameMsg.innerText = `🎉 Winner: ${winner}`;
  playWin();

  // update score
  scores[winner]++;
  renderScores();
  saveScores();

  // disable rest
  disableAll();
}

// reset board (with replay animation)
function resetBoard(withReplay = true){
  gameMsg.innerText = '';
  gameActive = true;
  turnO = true;
  updateTurnText();
  // remove winner classes & inline styles
  boxes.forEach(b => {
    b.classList.remove('winner');
    b.style.background = '';
    b.style.color = '';
    b.disabled = false;
    b.innerText = '';
  });

  // replay animation
  if(withReplay){
    boardEl.classList.remove('replay');
    // trigger reflow then add
    void boardEl.offsetWidth;
    boardEl.classList.add('replay');
    setTimeout(()=> boardEl.classList.remove('replay'), 450);
  }
}

// ======= AI: Easy (random) & Hard (minimax) =======

function computerMove(){
  const difficulty = aiDifficultySelect.value; // "easy" or "hard"
  const board = getBoardState();

  let moveIndex = -1;
  if(difficulty === 'easy'){
    const available = board.map((v,i)=> v ? -1 : i).filter(i => i >= 0);
    moveIndex = available[Math.floor(Math.random() * available.length)];
  } else {
    // Hard - minimax: AI plays as X (we trigger AI when it's X's turn)
    // We'll run minimax to pick best move
    moveIndex = bestMoveMinimax(board, 'X');
  }

  if(moveIndex >= 0) handleMove(moveIndex, true);
}

// Minimax implementation (unbeatable)
function bestMoveMinimax(board, aiPlayer){
  // returns index for best move for aiPlayer ('X' expected)
  let bestScore = -Infinity;
  let best = -1;

  for(let i=0;i<9;i++){
    if(!board[i]){
      board[i] = aiPlayer;
      const score = minimax(board, 0, false, aiPlayer);
      board[i] = '';
      if(score > bestScore){
        bestScore = score;
        best = i;
      }
    }
  }
  return best;
}

function minimax(board, depth, isMaximizing, aiPlayer){
  const result = evaluateBoard(board, aiPlayer);
  if(result !== null) return result;

  if(isMaximizing){
    let best = -Infinity;
    for(let i=0;i<9;i++){
      if(!board[i]){
        board[i] = aiPlayer;
        best = Math.max(best, minimax(board, depth+1, false, aiPlayer));
        board[i] = '';
      }
    }
    return best;
  } else {
    let best = Infinity;
    const human = aiPlayer === 'X' ? 'O' : 'X';
    for(let i=0;i<9;i++){
      if(!board[i]){
        board[i] = human;
        best = Math.min(best, minimax(board, depth+1, true, aiPlayer));
        board[i] = '';
      }
    }
    return best;
  }
}

// evaluation: if ai wins -> +10 - depth, if human wins -> -10 + depth, draw -> 0
function evaluateBoard(board, aiPlayer){
  for(const p of winPatterns){
    const [a,b,c] = p;
    if(board[a] && board[a] === board[b] && board[b] === board[c]){
      return board[a] === aiPlayer ? (10) : (-10);
    }
  }
  if(board.every(x => x)) return 0;
  return null; // game ongoing
}

// ======= EVENT LISTENERS =======
boxes.forEach((box, idx) => {
  box.addEventListener('click', () => {
    // ensure audio context resumed on first user gesture (for browsers that require)
    if(audioCtx.state === 'suspended') audioCtx.resume();
    handleMove(idx);
  });
});

resetBtn.addEventListener('click', () => {
  resetBoard(true);
});

resetScoresBtn.addEventListener('click', () => {
  scores = { X: 0, O: 0, Draw: 0 };
  saveScores();
  renderScores();
});

enableAiCheckbox.addEventListener('change', () => {
  // if enabling AI and it's X's turn immediately, let AI play after small delay
  if(enableAiCheckbox.checked && !turnO && gameActive){
    setTimeout(computerMove, 300);
  }
});

darkToggle.addEventListener('change', () => {
  if(darkToggle.checked){
    document.documentElement.setAttribute('data-theme','dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
});

// update turn text at start
updateTurnText();
loadScores();

// If AI is enabled and game starts with O (human) then fine.
// If user enables AI and it's X's turn (turnO=false), we call computerMove earlier.

