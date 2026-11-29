const fs = require("fs");

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    // não estoura erro por falha de limpeza
    require("../config/logger").logger.warn({ err, arquivo: filePath }, "falha ao remover arquivo");
  }
}

module.exports = { safeUnlink };