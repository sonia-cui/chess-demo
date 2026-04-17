/*
  国际象棋核心逻辑
  目标：
  1. 创建标准 8x8 棋盘
  2. 渲染标准开局
  3. 支持轮流走子、合法走子高亮、吃子和非法移动拦截

  当前阶段暂不支持：
  - AI 对战
  - 悔棋
  - 将军/将死完整判定
  - 王车易位
  - 吃过路兵
  - 兵升变
*/

const BOARD_SIZE = 8;
const FILE_LABELS = ["a", "b", "c", "d", "e", "f", "g", "h"];

// 使用 Unicode 国际象棋字符来显示棋子，不需要额外图片资源。
const PIECE_ICONS = {
  white: {
    king: "♔",
    queen: "♕",
    rook: "♖",
    bishop: "♗",
    knight: "♘",
    pawn: "♙"
  },
  black: {
    king: "♚",
    queen: "♛",
    rook: "♜",
    bishop: "♝",
    knight: "♞",
    pawn: "♟"
  }
};

let chessboardElement = null;
let turnLabelElement = null;
let checkLabelElement = null;
let resultLabelElement = null;

let board = [];
let currentTurn = "white";
let selectedPiece = null;
let legalMoves = [];
let gameOver = false;

// 等待页面结构准备完成后再初始化，避免 DOM 引用为空。
document.addEventListener("DOMContentLoaded", initializeGame);

function initializeGame() {
  chessboardElement = document.getElementById("chessboard");
  turnLabelElement = document.getElementById("turn-label");
  checkLabelElement = document.getElementById("check-label");
  resultLabelElement = document.getElementById("result-label");

  if (!chessboardElement || !turnLabelElement || !checkLabelElement || !resultLabelElement) {
    console.error("页面初始化失败：缺少棋盘、状态显示或结果提示节点。");
    return;
  }

  board = createInitialBoard();
  currentTurn = "white";
  selectedPiece = null;
  legalMoves = [];
  gameOver = false;

  renderCoordinateLabels();
  renderBoard();
  updateTurnLabel();
  updateCheckLabel("");
  updateResultLabel("");
}

// 创建标准开局棋盘数据。
function createInitialBoard() {
  const emptyBoard = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null)
  );

  const backRow = ["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"];

  backRow.forEach((type, column) => {
    emptyBoard[0][column] = createPiece(type, "black");
    emptyBoard[1][column] = createPiece("pawn", "black");
    emptyBoard[6][column] = createPiece("pawn", "white");
    emptyBoard[7][column] = createPiece(type, "white");
  });

  return emptyBoard;
}

function createPiece(type, color) {
  return { type, color };
}

// 渲染棋盘上的坐标标签。
function renderCoordinateLabels() {
  const topFiles = document.getElementById("top-files");
  const bottomFiles = document.getElementById("bottom-files");
  const leftRanks = document.getElementById("left-ranks");
  const rightRanks = document.getElementById("right-ranks");

  topFiles.innerHTML = "";
  bottomFiles.innerHTML = "";
  leftRanks.innerHTML = "";
  rightRanks.innerHTML = "";

  FILE_LABELS.forEach((file) => {
    topFiles.appendChild(createCoordinateCell(file));
    bottomFiles.appendChild(createCoordinateCell(file));
  });

  for (let rank = BOARD_SIZE; rank >= 1; rank -= 1) {
    leftRanks.appendChild(createCoordinateCell(String(rank)));
    rightRanks.appendChild(createCoordinateCell(String(rank)));
  }
}

function createCoordinateCell(text) {
  const cell = document.createElement("span");
  cell.textContent = text;
  return cell;
}

// 重新渲染整个棋盘，让界面始终与数据同步。
function renderBoard() {
  chessboardElement.classList.toggle("game-over", gameOver);
  chessboardElement.innerHTML = "";

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const squareButton = document.createElement("button");
      const piece = board[row][column];
      const isLightSquare = (row + column) % 2 === 0;

      squareButton.className = `square ${isLightSquare ? "light" : "dark"}`;
      squareButton.dataset.row = String(row);
      squareButton.dataset.column = String(column);
      squareButton.setAttribute("type", "button");
      squareButton.setAttribute("aria-label", `第 ${8 - row} 行，第 ${column + 1} 列`);

      if (selectedPiece && selectedPiece.row === row && selectedPiece.column === column) {
        squareButton.classList.add("selected");
      }

      const move = findMove(row, column);
      if (move) {
        squareButton.classList.add(move.isCapture ? "capture-target" : "move-target");
      }

      if (piece) {
        squareButton.textContent = PIECE_ICONS[piece.color][piece.type];
        squareButton.classList.add(piece.color === "white" ? "piece-white" : "piece-black");
      }

      squareButton.addEventListener("click", handleSquareClick);
      chessboardElement.appendChild(squareButton);
    }
  }
}

function updateTurnLabel() {
  turnLabelElement.textContent = gameOver
    ? "游戏结束"
    : currentTurn === "white"
      ? "白方"
      : "黑方";
}

function updateCheckLabel(message) {
  checkLabelElement.textContent = message;
}

function updateResultLabel(message) {
  resultLabelElement.textContent = message;
}

function handleSquareClick(event) {
  if (gameOver) {
    return;
  }

  const button = event.currentTarget;
  const row = Number(button.dataset.row);
  const column = Number(button.dataset.column);
  const clickedPiece = board[row][column];

  // 如果点中了当前已选棋子的合法落点，则执行移动。
  const clickedMove = findMove(row, column);
  if (selectedPiece && clickedMove) {
    makeMove(selectedPiece, clickedMove);
    return;
  }

  // 只能选择当前回合的棋子。
  if (!clickedPiece || clickedPiece.color !== currentTurn) {
    clearSelection();
    renderBoard();
    return;
  }

  selectedPiece = { row, column };
  legalMoves = getLegalMoves(row, column, clickedPiece);
  renderBoard();
}

function clearSelection() {
  selectedPiece = null;
  legalMoves = [];
}

function makeMove(from, move) {
  const movingPiece = board[from.row][from.column];

  board[move.row][move.column] = movingPiece;
  board[from.row][from.column] = null;

  const nextTurn = getOpponentColor(movingPiece.color);
  const isOpponentInCheck = isKingInCheck(nextTurn, board);
  const opponentHasLegalMoves = hasAnyLegalMoves(nextTurn, board);

  clearSelection();
  currentTurn = nextTurn;
  gameOver = isOpponentInCheck && !opponentHasLegalMoves;
  updateTurnLabel();
  updateCheckLabel(
    gameOver
      ? `${getColorLabel(nextTurn)}被将死`
      : isOpponentInCheck
        ? `${getColorLabel(nextTurn)}被将军`
        : ""
  );
  updateResultLabel(gameOver ? `${getColorLabel(movingPiece.color)}获胜` : "");
  renderBoard();
}

function findMove(row, column) {
  return legalMoves.find((move) => move.row === row && move.column === column) || null;
}

// 根据不同棋子的走法规则，返回所有合法移动位置。
function getLegalMoves(row, column, piece) {
  return getLegalMovesForBoard(board, row, column, piece);
}

function getLegalMovesForBoard(boardState, row, column, piece) {
  const candidateMoves = getPseudoLegalMoves(boardState, row, column, piece);

  return candidateMoves.filter((move) =>
    !wouldLeaveKingInCheck(boardState, { row, column }, move, piece.color)
  );
}

function getPseudoLegalMoves(boardState, row, column, piece) {
  switch (piece.type) {
    case "pawn":
      return getPawnMoves(boardState, row, column, piece.color);
    case "rook":
      return getSlidingMoves(boardState, row, column, piece.color, [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1]
      ]);
    case "bishop":
      return getSlidingMoves(boardState, row, column, piece.color, [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1]
      ]);
    case "queen":
      return getSlidingMoves(boardState, row, column, piece.color, [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1]
      ]);
    case "king":
      return getKingMoves(boardState, row, column, piece.color);
    case "knight":
      return getKnightMoves(boardState, row, column, piece.color);
    default:
      return [];
  }
}

function getPawnMoves(boardState, row, column, color) {
  const moves = [];
  const direction = color === "white" ? -1 : 1;
  const startRow = color === "white" ? 6 : 1;
  const nextRow = row + direction;

  // 兵向前走一步：目标格必须为空。
  if (isInBounds(nextRow, column) && !boardState[nextRow][column]) {
    moves.push({ row: nextRow, column, isCapture: false });

    // 兵首走可前进两格：中间和目标格都必须为空。
    const doubleStepRow = row + direction * 2;
    if (row === startRow && !boardState[doubleStepRow][column]) {
      moves.push({ row: doubleStepRow, column, isCapture: false });
    }
  }

  // 兵斜向吃子：只有目标格有敌方棋子时才允许。
  const captureOffsets = [-1, 1];
  captureOffsets.forEach((offset) => {
    const captureColumn = column + offset;
    if (!isInBounds(nextRow, captureColumn)) {
      return;
    }

    const targetPiece = boardState[nextRow][captureColumn];
    if (targetPiece && targetPiece.color !== color) {
      moves.push({ row: nextRow, column: captureColumn, isCapture: true });
    }
  });

  return moves;
}

function getSlidingMoves(boardState, row, column, color, directions) {
  const moves = [];

  directions.forEach(([rowStep, columnStep]) => {
    let nextRow = row + rowStep;
    let nextColumn = column + columnStep;

    while (isInBounds(nextRow, nextColumn)) {
      const targetPiece = boardState[nextRow][nextColumn];

      if (!targetPiece) {
        moves.push({ row: nextRow, column: nextColumn, isCapture: false });
      } else {
        if (targetPiece.color !== color) {
          moves.push({ row: nextRow, column: nextColumn, isCapture: true });
        }
        break;
      }

      nextRow += rowStep;
      nextColumn += columnStep;
    }
  });

  return moves;
}

function getKnightMoves(boardState, row, column, color) {
  const moves = [];
  const offsets = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1]
  ];

  offsets.forEach(([rowOffset, columnOffset]) => {
    const targetRow = row + rowOffset;
    const targetColumn = column + columnOffset;

    if (!isInBounds(targetRow, targetColumn)) {
      return;
    }

    const targetPiece = boardState[targetRow][targetColumn];
    if (!targetPiece) {
      moves.push({ row: targetRow, column: targetColumn, isCapture: false });
      return;
    }

    if (targetPiece.color !== color) {
      moves.push({ row: targetRow, column: targetColumn, isCapture: true });
    }
  });

  return moves;
}

function getKingMoves(boardState, row, column, color) {
  const moves = [];

  for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
    for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
      if (rowOffset === 0 && columnOffset === 0) {
        continue;
      }

      const targetRow = row + rowOffset;
      const targetColumn = column + columnOffset;

      if (!isInBounds(targetRow, targetColumn)) {
        continue;
      }

      const targetPiece = boardState[targetRow][targetColumn];
      if (!targetPiece) {
        moves.push({ row: targetRow, column: targetColumn, isCapture: false });
        continue;
      }

      if (targetPiece.color !== color) {
        moves.push({ row: targetRow, column: targetColumn, isCapture: true });
      }
    }
  }

  return moves;
}

function wouldLeaveKingInCheck(boardState, from, move, color) {
  const simulatedBoard = simulateMove(boardState, from, move);
  return isKingInCheck(color, simulatedBoard);
}

function hasAnyLegalMoves(color, boardState) {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const piece = boardState[row][column];

      if (!piece || piece.color !== color) {
        continue;
      }

      if (getLegalMovesForBoard(boardState, row, column, piece).length > 0) {
        return true;
      }
    }
  }

  return false;
}

function simulateMove(boardState, from, move) {
  const simulatedBoard = boardState.map((row) => row.slice());
  const movingPiece = simulatedBoard[from.row][from.column];

  simulatedBoard[move.row][move.column] = movingPiece;
  simulatedBoard[from.row][from.column] = null;

  return simulatedBoard;
}

function isKingInCheck(color, boardState) {
  const kingPosition = findKingPosition(color, boardState);
  if (!kingPosition) {
    return false;
  }

  return isSquareUnderAttack(
    kingPosition.row,
    kingPosition.column,
    getOpponentColor(color),
    boardState
  );
}

function findKingPosition(color, boardState) {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const piece = boardState[row][column];
      if (piece && piece.type === "king" && piece.color === color) {
        return { row, column };
      }
    }
  }

  return null;
}

function isSquareUnderAttack(targetRow, targetColumn, attackerColor, boardState) {
  const pawnDirection = attackerColor === "white" ? -1 : 1;
  const attackingPawnRow = targetRow - pawnDirection;

  for (const pawnColumnOffset of [-1, 1]) {
    const attackingPawnColumn = targetColumn + pawnColumnOffset;

    if (!isInBounds(attackingPawnRow, attackingPawnColumn)) {
      continue;
    }

    const piece = boardState[attackingPawnRow][attackingPawnColumn];
    if (piece && piece.color === attackerColor && piece.type === "pawn") {
      return true;
    }
  }

  const knightOffsets = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1]
  ];

  for (const [rowOffset, columnOffset] of knightOffsets) {
    const sourceRow = targetRow + rowOffset;
    const sourceColumn = targetColumn + columnOffset;

    if (!isInBounds(sourceRow, sourceColumn)) {
      continue;
    }

    const piece = boardState[sourceRow][sourceColumn];
    if (piece && piece.color === attackerColor && piece.type === "knight") {
      return true;
    }
  }

  for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
    for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
      if (rowOffset === 0 && columnOffset === 0) {
        continue;
      }

      const sourceRow = targetRow + rowOffset;
      const sourceColumn = targetColumn + columnOffset;

      if (!isInBounds(sourceRow, sourceColumn)) {
        continue;
      }

      const piece = boardState[sourceRow][sourceColumn];
      if (piece && piece.color === attackerColor && piece.type === "king") {
        return true;
      }
    }
  }

  const rookDirections = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  if (isAttackedBySlidingPiece(targetRow, targetColumn, attackerColor, boardState, rookDirections, [
    "rook",
    "queen"
  ])) {
    return true;
  }

  const bishopDirections = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
  ];

  return isAttackedBySlidingPiece(
    targetRow,
    targetColumn,
    attackerColor,
    boardState,
    bishopDirections,
    ["bishop", "queen"]
  );
}

function isAttackedBySlidingPiece(targetRow, targetColumn, attackerColor, boardState, directions, types) {
  for (const [rowStep, columnStep] of directions) {
    let row = targetRow + rowStep;
    let column = targetColumn + columnStep;

    while (isInBounds(row, column)) {
      const piece = boardState[row][column];

      if (!piece) {
        row += rowStep;
        column += columnStep;
        continue;
      }

      if (piece.color === attackerColor && types.includes(piece.type)) {
        return true;
      }

      break;
    }
  }

  return false;
}

function getOpponentColor(color) {
  return color === "white" ? "black" : "white";
}

function getColorLabel(color) {
  return color === "white" ? "白方" : "黑方";
}

function isInBounds(row, column) {
  return row >= 0 && row < BOARD_SIZE && column >= 0 && column < BOARD_SIZE;
}
