export interface ItemCatalogoArma {
  tipo: string;
  fabricante: string;
  modelo: string;
  calibrePadrao?: string;
}

export const TIPOS_ARMA_PADRAO = [
  'PISTOLA',
  'REVÓLVER',
  'CARABINA / FUZIL',
  'ESPINGARDA',
] as const;

export type TipoArmaPadrao = (typeof TIPOS_ARMA_PADRAO)[number];

export const CATALOGO_BASE_ARMAS: ItemCatalogoArma[] = [
  // ==========================================
  // PISTOLAS
  // ==========================================
  // TAURUS
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'G2C', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'G2C .38 TPC', calibrePadrao: '.38 TPC' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'G2S', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'G3', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'G3C', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'G3 TORO', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'G3C TORO', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'GX2', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'GX4', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'GX4 TORO', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'GX4 XL', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'GX4 CARRY', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'GX4 CARRY .38 TPC', calibrePadrao: '.38 TPC' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'GX4 CARRY TORO', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TS9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TS9 .38 TPC', calibrePadrao: '.38 TPC' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TH9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TH9C', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TH380', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TH380C', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TH40', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TH40C', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 58', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 58 HC PLUS', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 59', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 92', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 100', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 638', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 738', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 809', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 838', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 838C', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 840', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 845', calibrePadrao: '.45 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 917', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 938', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 940', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 24/7', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 1911', calibrePadrao: '.45 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'PT 1911 9MM', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: '1911 OFFICER', calibrePadrao: '.45 ACP' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TX22', calibrePadrao: '.22 LR' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TX22 COMPACT', calibrePadrao: '.22 LR' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TX38TPC', calibrePadrao: '.38 TPC' },
  { tipo: 'PISTOLA', fabricante: 'TAURUS', modelo: 'TX38 TPC', calibrePadrao: '.38 TPC' },

  // GLOCK
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G17 GEN5', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G17', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G19 GEN5', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G19', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G19X', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G20', calibrePadrao: '10mm AUTO' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G21', calibrePadrao: '.45 ACP' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G22 GEN5', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G22', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G23', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G25', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G26', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G28', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G34', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G42', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G43', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G43X', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G43X MOS', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G44', calibrePadrao: '.22 LR' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G45', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G45 MOS', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G47', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GLOCK', modelo: 'G48', calibrePadrao: '9mm LUGER' },

  // CZ (CESKA ZBROJOVKA)
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'P-10 C', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'P-10 F', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'P-10 S', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'P-10 M', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'CZ 75', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'CZ 75 B', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'CZ 75 COMPACT', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'CZ 75 SP-01 SHADOW', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'SHADOW 2', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'SHADOW 2 COMPACT', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'TS 2', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'P-07', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CZ', modelo: 'P-09', calibrePadrao: '9mm LUGER' },

  // SIG SAUER
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P320', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'M17', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'M18', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P320 M17', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P320 M18', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P320 XFIVE', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P365', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P365X', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P365 XL', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P365 XMACRO', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P226', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P229', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SIG SAUER', modelo: 'P322', calibrePadrao: '.22 LR' },

  // CANIK
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'TP9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'TP9SF', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'TP9 SF', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'TP9 SFX', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'TP9 ELITE', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'TP9 SUB ELITE', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'RIVAL', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'SFX RIVAL', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'SFX RIVAL-S', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'METE SF', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'METE SFT', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'METE SFX', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'METE MC9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'CANIK', modelo: 'TTI COMBAT', calibrePadrao: '9mm LUGER' },

  // IMBEL
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'MD1', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'MD2', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'MD5', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'MD6', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'MD7', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'GC MD1', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'GC MD2', calibrePadrao: '.45 ACP' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'GC MD5', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'GC MD6', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'GC MD7', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'IMBEL', modelo: 'M1911 A1', calibrePadrao: '.45 ACP' },

  // BERETTA
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: 'APX', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: 'APX A1', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: 'APX CENTURION', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: '92FS', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: '92X', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: 'M9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: 'M9A3', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: 'PX4 STORM', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BERETTA', modelo: '80X CHEETAH', calibrePadrao: '.380 ACP' },

  // SMITH & WESSON
  { tipo: 'PISTOLA', fabricante: 'SMITH & WESSON', modelo: 'M&P 9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SMITH & WESSON', modelo: 'SHIELD', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SMITH & WESSON', modelo: 'M&P 9 SHIELD', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SMITH & WESSON', modelo: 'M&P 9 SHIELD PLUS', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SMITH & WESSON', modelo: 'M&P 40', calibrePadrao: '.40 S&W' },
  { tipo: 'PISTOLA', fabricante: 'SMITH & WESSON', modelo: 'EQUALIZER', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SMITH & WESSON', modelo: 'BODYGUARD 380', calibrePadrao: '.380 ACP' },

  // SPRINGFIELD ARMORY
  { tipo: 'PISTOLA', fabricante: 'SPRINGFIELD ARMORY', modelo: 'HELLCAT', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SPRINGFIELD ARMORY', modelo: 'HELLCAT PRO', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SPRINGFIELD ARMORY', modelo: 'ECHELON', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SPRINGFIELD ARMORY', modelo: '1911', calibrePadrao: '.45 ACP' },
  { tipo: 'PISTOLA', fabricante: 'SPRINGFIELD ARMORY', modelo: 'XD', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SPRINGFIELD ARMORY', modelo: 'XD-M', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SPRINGFIELD ARMORY', modelo: 'XD-S', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'SPRINGFIELD ARMORY', modelo: 'PRODIGY', calibrePadrao: '9mm LUGER' },

  // COLT
  { tipo: 'PISTOLA', fabricante: 'COLT', modelo: '1911', calibrePadrao: '.45 ACP' },

  // AREX
  { tipo: 'PISTOLA', fabricante: 'AREX', modelo: 'DELTA', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'AREX', modelo: 'DELTA GEN 2', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'AREX', modelo: 'ZERO 1', calibrePadrao: '9mm LUGER' },

  // TANFOGLIO
  { tipo: 'PISTOLA', fabricante: 'TANFOGLIO', modelo: 'STOCK II', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TANFOGLIO', modelo: 'STOCK III', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TANFOGLIO', modelo: 'DEFORCE', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TANFOGLIO', modelo: 'FORCE', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TANFOGLIO', modelo: 'FORCE PLUS', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'TANFOGLIO', modelo: 'COMBAT', calibrePadrao: '9mm LUGER' },

  // WALTHER
  { tipo: 'PISTOLA', fabricante: 'WALTHER', modelo: 'PDP', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'WALTHER', modelo: 'PPQ', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'WALTHER', modelo: 'P22', calibrePadrao: '.22 LR' },
  { tipo: 'PISTOLA', fabricante: 'WALTHER', modelo: 'PPK', calibrePadrao: '.380 ACP' },

  // RUGER
  { tipo: 'PISTOLA', fabricante: 'RUGER', modelo: 'LCP', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'RUGER', modelo: 'LCP II', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'RUGER', modelo: 'LCP MAX', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'RUGER', modelo: 'SECURITY-9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'RUGER', modelo: 'SECURITY-380', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'RUGER', modelo: 'MARK IV', calibrePadrao: '.22 LR' },

  // STOEGER
  { tipo: 'PISTOLA', fabricante: 'STOEGER', modelo: 'STR-9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'STOEGER', modelo: 'STR-9C', calibrePadrao: '9mm LUGER' },

  // BROWNING
  { tipo: 'PISTOLA', fabricante: 'BROWNING', modelo: 'HI-POWER', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'BROWNING', modelo: 'BUCK MARK', calibrePadrao: '.22 LR' },

  // BERSA / GRAND POWER / IWI / HK / FN
  { tipo: 'PISTOLA', fabricante: 'BERSA', modelo: 'THUNDER 380', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'BERSA', modelo: 'THUNDER 380 PLUS', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'BERSA', modelo: 'TPR9', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'GRAND POWER', modelo: 'G380', calibrePadrao: '.380 ACP' },
  { tipo: 'PISTOLA', fabricante: 'GRAND POWER', modelo: 'K100', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'IWI', modelo: 'MASADA', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'IWI', modelo: 'JERICHO 941', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'FN', modelo: '509', calibrePadrao: '9mm LUGER' },
  { tipo: 'PISTOLA', fabricante: 'HK', modelo: 'VP9', calibrePadrao: '9mm LUGER' },

  // ==========================================
  // REVÓLVERES
  // ==========================================
  // TAURUS
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 82', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 82S', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 85', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 85S', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 88', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 889', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 838', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 856', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 817', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 718', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 605', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 608', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 627 TRACKER', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 692', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 410 THE JUDGE', calibrePadrao: '36 GA' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 357', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 94', calibrePadrao: '.22 LR' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RAGING BULL', calibrePadrao: '.44 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RAGING HUNTER .44', calibrePadrao: '.44 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RAGING HUNTER .357', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'TAURUS', modelo: 'RT 454 CASULL', calibrePadrao: '.454 CASULL' },

  // SMITH & WESSON
  { tipo: 'REVÓLVER', fabricante: 'SMITH & WESSON', modelo: 'MODEL 686', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'SMITH & WESSON', modelo: 'MODEL 629', calibrePadrao: '.44 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'SMITH & WESSON', modelo: 'MODEL 19', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'SMITH & WESSON', modelo: 'MODEL 60', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'SMITH & WESSON', modelo: 'MODEL 29', calibrePadrao: '.44 MAG' },

  // ROSSI / AMADEO ROSSI
  { tipo: 'REVÓLVER', fabricante: 'ROSSI', modelo: 'RT 718', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'ROSSI', modelo: 'R972', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'ROSSI', modelo: 'R851', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'ROSSI', modelo: 'RP63', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'ROSSI', modelo: 'RM66', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'ROSSI', modelo: 'PRINCESS', calibrePadrao: '.22 LR' },
  { tipo: 'REVÓLVER', fabricante: 'AMADEO ROSSI', modelo: 'RT 718', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'AMADEO ROSSI', modelo: 'R972', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'AMADEO ROSSI', modelo: 'R851', calibrePadrao: '.38 SPL' },
  { tipo: 'REVÓLVER', fabricante: 'AMADEO ROSSI', modelo: 'RP63', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'AMADEO ROSSI', modelo: 'RM66', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'AMADEO ROSSI', modelo: 'PRINCESS', calibrePadrao: '.22 LR' },

  // COLT
  { tipo: 'REVÓLVER', fabricante: 'COLT', modelo: 'PYTHON', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'COLT', modelo: 'ANACONDA', calibrePadrao: '.44 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'COLT', modelo: 'KING COBRA', calibrePadrao: '.357 MAG' },

  // RUGER
  { tipo: 'REVÓLVER', fabricante: 'RUGER', modelo: 'GP100', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'RUGER', modelo: 'SP101', calibrePadrao: '.357 MAG' },
  { tipo: 'REVÓLVER', fabricante: 'RUGER', modelo: 'REDHAWK', calibrePadrao: '.44 MAG' },

  // ==========================================
  // CARABINAS / FUZIS
  // ==========================================
  // TAURUS
  { tipo: 'CARABINA / FUZIL', fabricante: 'TAURUS', modelo: 'T4', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'TAURUS', modelo: 'CTT40', calibrePadrao: '.40 S&W' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'TAURUS', modelo: 'CT9', calibrePadrao: '9mm LUGER' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'TAURUS', modelo: 'CT30', calibrePadrao: '.30 CARBINE' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'TAURUS', modelo: 'T9', calibrePadrao: '9mm LUGER' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'TAURUS', modelo: 'BM-F-9', calibrePadrao: '9mm LUGER' },

  // CBC
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: '7022', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: '7022 WAY', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: '7022 TACTICAL', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: '8122', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: '8022', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: '8117', calibrePadrao: '.17 HMR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: 'RIO BRAVO', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: 'DELTA', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CBC', modelo: '122', calibrePadrao: '.22 LR' },

  // ROSSI / AMADEO ROSSI
  { tipo: 'CARABINA / FUZIL', fabricante: 'ROSSI', modelo: 'PUMA', calibrePadrao: '.357 MAG' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'ROSSI', modelo: 'PUMA .357', calibrePadrao: '.357 MAG' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'ROSSI', modelo: 'PUMA .38', calibrePadrao: '.38 SPL' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'ROSSI', modelo: 'PUMA .44', calibrePadrao: '.44 MAG' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'ROSSI', modelo: 'GALLERY', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'ROSSI', modelo: 'R92', calibrePadrao: '.357 MAG' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'ROSSI', modelo: 'R95', calibrePadrao: '.30-30 WIN' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'AMADEO ROSSI', modelo: 'PUMA', calibrePadrao: '.357 MAG' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'AMADEO ROSSI', modelo: 'PUMA .357', calibrePadrao: '.357 MAG' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'AMADEO ROSSI', modelo: 'PUMA .38', calibrePadrao: '.38 SPL' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'AMADEO ROSSI', modelo: 'PUMA .44', calibrePadrao: '.44 MAG' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'AMADEO ROSSI', modelo: 'GALLERY', calibrePadrao: '.22 LR' },

  // IMBEL
  { tipo: 'CARABINA / FUZIL', fabricante: 'IMBEL', modelo: 'IA2 5.56', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'IMBEL', modelo: 'IA2 7.62', calibrePadrao: '.308 WIN / 7.62 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'IMBEL', modelo: 'FAL', calibrePadrao: '.308 WIN / 7.62 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'IMBEL', modelo: 'MD97', calibrePadrao: '.223 REM / 5.56 NATO' },

  // RUGER
  { tipo: 'CARABINA / FUZIL', fabricante: 'RUGER', modelo: '10/22', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'RUGER', modelo: 'AR-556', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'RUGER', modelo: 'PC CARBINE', calibrePadrao: '9mm LUGER' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'RUGER', modelo: 'PRECISION RIFLE', calibrePadrao: '.308 WIN / 7.62 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'RUGER', modelo: 'AMERICAN RIFLE', calibrePadrao: '.308 WIN / 7.62 NATO' },

  // SMITH & WESSON
  { tipo: 'CARABINA / FUZIL', fabricante: 'SMITH & WESSON', modelo: 'M&P 15', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'SMITH & WESSON', modelo: 'M&P 15-22', calibrePadrao: '.22 LR' },

  // CZ
  { tipo: 'CARABINA / FUZIL', fabricante: 'CZ', modelo: 'SCORPION', calibrePadrao: '9mm LUGER' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CZ', modelo: 'SCORPION EVO 3', calibrePadrao: '9mm LUGER' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CZ', modelo: 'CZ 457', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'CZ', modelo: 'CZ 600', calibrePadrao: '.308 WIN / 7.62 NATO' },

  // COLT / SPRINGFIELD / SIG / WINCHESTER / REMINGTON / OUTROS
  { tipo: 'CARABINA / FUZIL', fabricante: 'COLT', modelo: 'M4', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'SPRINGFIELD ARMORY', modelo: 'M1A', calibrePadrao: '.308 WIN / 7.62 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'SPRINGFIELD ARMORY', modelo: 'SAINT', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'SIG SAUER', modelo: 'M400', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'SIG SAUER', modelo: 'MPX', calibrePadrao: '9mm LUGER' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'WINCHESTER', modelo: 'MODEL 70', calibrePadrao: '.308 WIN / 7.62 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'WINCHESTER', modelo: 'WILDCAT', calibrePadrao: '.22 LR' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'REMINGTON', modelo: '700', calibrePadrao: '.308 WIN / 7.62 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'FIRE EAGLE', modelo: 'FE-9', calibrePadrao: '9mm LUGER' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'FIRE EAGLE', modelo: 'FE-556', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'DANIEL DEFENSE', modelo: 'DDM4 V7', calibrePadrao: '.223 REM / 5.56 NATO' },
  { tipo: 'CARABINA / FUZIL', fabricante: 'TIKKA', modelo: 'T3X', calibrePadrao: '.308 WIN / 7.62 NATO' },

  // ==========================================
  // ESPINGARDAS
  // ==========================================
  // CBC
  { tipo: 'ESPINGARDA', fabricante: 'CBC', modelo: 'PUMP MILITARY 3.0', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'CBC', modelo: 'PUMP TACTICAL', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'CBC', modelo: '586', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'CBC', modelo: '586.2', calibrePadrao: '12 GA' },

  // TAURUS
  { tipo: 'ESPINGARDA', fabricante: 'TAURUS', modelo: 'ST12', calibrePadrao: '12 GA' },

  // BOITO
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'MIURA I', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'MIURA II', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'REÚNA 12GA', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'REÚNA 20GA', calibrePadrao: '20 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'REÚNA 28GA', calibrePadrao: '28 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'REÚNA 36GA', calibrePadrao: '36 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'ERA 2001', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'PUMP', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'BS-A1', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BOITO', modelo: 'A-680', calibrePadrao: '12 GA' },

  // REMINGTON / WINCHESTER / BENELLI / BERETTA / STOEGER / MOSSBERG / HATSAN / HUGLU
  { tipo: 'ESPINGARDA', fabricante: 'REMINGTON', modelo: '870', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'WINCHESTER', modelo: 'SXP', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'WINCHESTER', modelo: 'SX4', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BENELLI', modelo: 'SUPERNOVA', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BENELLI', modelo: 'M4', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BENELLI', modelo: 'M2', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'STOEGER', modelo: 'M3000', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'STOEGER', modelo: 'M3500', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BERETTA', modelo: 'A400', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BERETTA', modelo: 'DT11', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'BERETTA', modelo: '1301 TACTICAL', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'MOSSBERG', modelo: '500', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'MOSSBERG', modelo: '590', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'MOSSBERG', modelo: 'MAVERICK 88', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'HATSAN', modelo: 'ESCORT', calibrePadrao: '12 GA' },
  { tipo: 'ESPINGARDA', fabricante: 'HUGLU', modelo: 'ATROX', calibrePadrao: '12 GA' },
];

export function normalizarTipoArma(tipo?: string | null): string {
  if (!tipo) return '';
  const t = tipo.trim().toUpperCase();
  if (t.includes('PISTOLA')) return 'PISTOLA';
  if (t.includes('REV') || t.includes('VOLVER')) return 'REVÓLVER';
  if (t.includes('CARABINA') || t.includes('FUZIL') || t.includes('RIFLE')) return 'CARABINA / FUZIL';
  if (t.includes('ESPINGARDA') || t.includes('SHOTGUN')) return 'ESPINGARDA';
  return t;
}

function chaveCompactaModelo(modelo: string): string {
  return (modelo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Identifica o tipo de arma ('PISTOLA' | 'REVÓLVER' | 'CARABINA / FUZIL' | 'ESPINGARDA')
 * a partir do nome do modelo, consultando o catálogo (exato e compacto) e heurísticas de mercado.
 */
export function inferirTipoArmaPorModelo(
  modelo?: string | null,
  catalogo: ItemCatalogoArma[] = CATALOGO_BASE_ARMAS
): TipoArmaPadrao | '' {
  if (!modelo || !modelo.trim()) return '';
  const modUpper = modelo.trim().toUpperCase();
  const modCompacto = chaveCompactaModelo(modUpper);

  // 1. Match exato no catálogo (inclui armas já cadastradas nos clientes + base oficial)
  const exato = catalogo.find(i => i.modelo.trim().toUpperCase() === modUpper);
  if (exato?.tipo) {
    const t = normalizarTipoArma(exato.tipo);
    if ((TIPOS_ARMA_PADRAO as readonly string[]).includes(t)) return t as TipoArmaPadrao;
  }

  // 2. Match compacto (ignora espaços, hífens e acentos — ex: "TP9SF" == "TP9 SF", "TX38TPC" == "TX38 TPC")
  const compacto = catalogo.find(i => chaveCompactaModelo(i.modelo) === modCompacto);
  if (compacto?.tipo) {
    const t = normalizarTipoArma(compacto.tipo);
    if ((TIPOS_ARMA_PADRAO as readonly string[]).includes(t)) return t as TipoArmaPadrao;
  }

  // 3. Heurísticas de modelos brasileiros e importados (caso o usuário tenha variações no banco)
  // Revólveres
  if (
    /^(RT\s?\d|R\s?972|R\s?851|RP\s?63|RM\s?66|MODEL\s?(10|19|29|60|629|642|686|500)\b|686\b|PYTHON|ANACONDA|KING\s?COBRA|COBRA|GP100|SP101|REDHAWK|BLACKHAWK|VAQUERO|WRANGLER|LCR\b|RAGING\s?(BULL|HUNTER)|PRINCESS|THE\s?JUDGE|JUDGE\b)/.test(
      modUpper
    )
  ) {
    return 'REVÓLVER';
  }

  // Espingardas
  if (
    /(PUMP|MILITARY\s?3\.0|MIURA|ERA\s?2001|RE[UÚ]NA|A-?680|SUPERNOVA|M3000|M3500|P3000|P3500|A400|A300|DT11|1301|MAVERICK|MOSSBERG|ESCORT|ATROX|RENOVA|CHURCHILL|KARATAY|\bSXP\b|\bSX4\b|CITORI|CYNERGY|MAXUS|\bST12\b|^586(\.2)?$|^870\b|^1100\b|^11-87\b|^500\b|^590\b|\bKSG\b|\bKS7\b|\bTS12\b|POMBA|CONDOR|COACH\s?GUN|BS-?A1|\b12\s?GA\b|\b20\s?GA\b|\b28\s?GA\b|\b36\s?GA\b)/.test(
      modUpper
    )
  ) {
    return 'ESPINGARDA';
  }

  // Carabinas / Fuzis
  if (
    /^(T4\b|T9\b|CTT\s?40|CT\s?(9|30|40)\b|BM-?F|7022|8122|8022|8117|7122|122(\.2)?\b|RIO\s?BRAVO|PUMA|GALLERY|IA2|FAL\b|PARAFAL|MD97|M964|10\/22|AR-?15|AR-?9|AR-?556|M&P\s?15|SCORPION|CZ\s?(455|457|512|527|557|600)|BREN|MODEL\s?(70|94|1873)\b|WILDCAT|^700\b|^597\b|^783\b|M1A\b|M4\b|M400|MPX|MCX|SAINT|HELLION|MINI-?14|PC\s?CARBINE|PRECISION\s?RIFLE|AMERICAN\s?RIFLE|STRIBOG|VECTOR|DDM4|MK18|ZION-?15|TAVOR|X95|GALIL|SCAR|PS90|SUB-?2000|T3X|T1X|AXIS|1894|1895|336|BIG\s?BOY|GOLDEN\s?BOY|R92\b|R95\b|CIRCUIT\s?JUDGE|CX4|PMX|X-?BOLT|A-?BOLT|BLR|URKO|FE-?9|FE-?556)/.test(
      modUpper
    ) ||
    /(CARABINA|FUZIL|RIFLE)/.test(modUpper)
  ) {
    return 'CARABINA / FUZIL';
  }

  // Pistolas
  if (
    /^(G\s?(2C|2S|3|3C|X2|X4|17|19|20|21|22|23|25|26|27|28|29|30|34|42|43|44|45|47|48)|TH\s?\d|TS\s?9|TS\s?2|TX\s?(22|38)|PT\s?\d|1911|M1911|911|MD\s?[12567]|GC\s?MD|TC\s?MD|APX|92FS|92X|M9\b|M9A|PX4|80X|84FS|P-?10|P-?07|P-?09|CZ\s?(75|83)|SHADOW|SP-?01|P320|P365|P226|P229|P238|P938|P322|M17\b|M18\b|M&P\s?(9|40|380)|SHIELD|EQUALIZER|BODYGUARD|SD9|TP9|RIVAL|SFX|METE|TTI\s?COMBAT|HELLCAT|ECHELON|XD\b|XD-|PRODIGY|PPQ|PDP|P22\b|PPK|PK380|Q5|LCP|SECURITY-?(9|380)|SR9|SR22|MAX-?9|MARK\s?IV|STR-?9|COUGAR|STOCK\s?I|DEFORCE|FORCE|COMBAT|LIMITED|HI-?POWER|BUCK\s?MARK|DELTA\s?(GEN|$)|ZERO\s?[12]|THUNDER|TPR|BP9|BP380|K100|G380|Q100|X-?CALIBUR|MASADA|JERICHO|VP9|USP|P30|HK45|509|FNX|FIVE-?SEVEN)/.test(
      modUpper
    ) ||
    /(PISTOLA)/.test(modUpper)
  ) {
    return 'PISTOLA';
  }

  return '';
}

export const CALIBRES_COMPATIVEIS_POR_TIPO: Record<string, string[]> = {
  'PISTOLA': [
    '9mm LUGER',
    '.380 ACP',
    '.38 TPC',
    '.40 S&W',
    '.45 ACP',
    '.22 LR',
    '10mm AUTO',
    '.38 SPL',
    '.357 SIG',
    '.32 AUTO',
    '6.35mm / .25 AUTO',
    '5.7x28mm'
  ],
  'REVÓLVER': [
    '.38 SPL',
    '.357 MAG',
    '.44 MAG',
    '.22 LR',
    '.22 WMR',
    '.454 CASULL',
    '.45 COLT',
    '.44-40 WIN',
    '.32 S&W',
    '.32 S&W LONG',
    '36 GA',
    '9mm LUGER'
  ],
  'CARABINA / FUZIL': [
    '.22 LR',
    '.22 WMR',
    '.17 HMR',
    '.223 REM / 5.56 NATO',
    '.308 WIN / 7.62 NATO',
    '.30-06 SPRG',
    '.357 MAG',
    '.38 SPL',
    '.38 TPC',
    '.44 MAG',
    '.44-40 WIN',
    '9mm LUGER',
    '.40 S&W',
    '.45 ACP',
    '6.5 CREEDMOOR',
    '.300 BLACKOUT',
    '7.62x39mm',
    '7.62x54R'
  ],
  'ESPINGARDA': [
    '12 GA',
    '20 GA',
    '28 GA',
    '36 GA',
    '16 GA',
    '24 GA',
    '32 GA',
    '40 GA'
  ]
};

export function obterCalibresCompativeis(
  tipo?: string | null,
  modelo?: string | null,
  catalogo: ItemCatalogoArma[] = CATALOGO_BASE_ARMAS,
  calibresExtras: string[] = []
): string[] {
  const tipoNorm = normalizarTipoArma(tipo);
  const modNorm = modelo?.trim().toUpperCase() || '';

  // 1. Descobrir se há um calibre padrão conhecido para o modelo
  let calibreDoModelo: string | undefined;
  if (modNorm) {
    const itemEncontrado = catalogo.find(i =>
      i.modelo.toUpperCase() === modNorm &&
      (!tipoNorm || normalizarTipoArma(i.tipo) === tipoNorm) &&
      i.calibrePadrao
    );
    if (itemEncontrado?.calibrePadrao) {
      calibreDoModelo = itemEncontrado.calibrePadrao;
    }
  }

  // 2. Base de calibres compatíveis por tipo
  const baseCalibres = tipoNorm && CALIBRES_COMPATIVEIS_POR_TIPO[tipoNorm]
    ? [...CALIBRES_COMPATIVEIS_POR_TIPO[tipoNorm]]
    : [
        '9mm LUGER', '.380 ACP', '.38 TPC', '.40 S&W', '.45 ACP', '.22 LR',
        '.38 SPL', '.357 MAG', '.44 MAG', '.223 REM / 5.56 NATO',
        '.308 WIN / 7.62 NATO', '12 GA', '20 GA', '28 GA', '36 GA'
      ];

  // 3. Montar conjunto com prioridade para o calibre do modelo
  const lista = new Set<string>();
  if (calibreDoModelo) {
    lista.add(calibreDoModelo);
  }

  baseCalibres.forEach(c => lista.add(c));

  if (calibresExtras && calibresExtras.length > 0) {
    calibresExtras.forEach(c => {
      if (c) {
        lista.add(c);
      }
    });
  }

  return Array.from(lista).filter(Boolean);
}

export function obterDadosPorModelo(
  modelo: string,
  catalogo: ItemCatalogoArma[] = CATALOGO_BASE_ARMAS
): { tipo?: string; fabricante?: string; calibrePadrao?: string } | null {
  if (!modelo) return null;
  const modNorm = modelo.trim().toUpperCase();
  const modCompacto = chaveCompactaModelo(modNorm);
  const item =
    catalogo.find(i => i.modelo.toUpperCase() === modNorm) ||
    catalogo.find(i => chaveCompactaModelo(i.modelo) === modCompacto);
  if (!item) {
    const inferido = inferirTipoArmaPorModelo(modNorm, catalogo);
    return inferido ? { tipo: inferido } : null;
  }
  return {
    tipo: normalizarTipoArma(item.tipo),
    fabricante: item.fabricante,
    calibrePadrao: item.calibrePadrao || undefined
  };
}
