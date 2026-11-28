/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/seguro_bares.json`.
 */
export type SeguroBares = {
  "address": "J9pQ5gDtZowaeksqvY1KZRQhjSJCm7PwindgxF2HDpFP",
  "metadata": {
    "name": "seguroBares",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Seguro paramétrico para bares en Solana (Dev3pack)"
  },
  "instructions": [
    {
      "name": "buyPolicy",
      "docs": [
        "El bar compra una póliza. La prima se calcula en cadena con el precio",
        "guardado; `max_premium` protege al bar si el precio se movió."
      ],
      "discriminator": [
        0,
        59,
        201,
        101,
        183,
        3,
        41,
        24
      ],
      "accounts": [
        {
          "name": "buyer",
          "writable": true,
          "signer": true
        },
        {
          "name": "pool",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "pool"
          ]
        },
        {
          "name": "matchAccount",
          "writable": true
        },
        {
          "name": "buyerToken",
          "writable": true
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount"
              },
              {
                "kind": "account",
                "path": "buyer"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "payout",
          "type": "u64"
        },
        {
          "name": "maxPremium",
          "type": "u64"
        }
      ]
    },
    {
      "name": "claim",
      "docs": [
        "El bar reclama el pago si el local perdió. Una sola vez por póliza."
      ],
      "discriminator": [
        62,
        198,
        214,
        193,
        213,
        159,
        108,
        210
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "policy"
          ]
        },
        {
          "name": "pool",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "pool"
          ]
        },
        {
          "name": "matchAccount"
        },
        {
          "name": "policy",
          "writable": true
        },
        {
          "name": "ownerToken",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "createMatch",
      "docs": [
        "El oráculo registra un partido con su hora de inicio y el precio inicial."
      ],
      "discriminator": [
        107,
        2,
        184,
        145,
        70,
        142,
        17,
        165
      ],
      "accounts": [
        {
          "name": "oracle",
          "writable": true,
          "signer": true,
          "relations": [
            "pool"
          ]
        },
        {
          "name": "pool"
        },
        {
          "name": "matchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  116,
                  99,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "pool"
              },
              {
                "kind": "arg",
                "path": "matchId"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "matchId",
          "type": "string"
        },
        {
          "name": "kickoffTs",
          "type": "i64"
        },
        {
          "name": "loseProbBps",
          "type": "u16"
        }
      ]
    },
    {
      "name": "depositLiquidity",
      "docs": [
        "Un proveedor de liquidez deposita tokens en la bóveda del pool."
      ],
      "discriminator": [
        245,
        99,
        59,
        25,
        151,
        71,
        233,
        249
      ],
      "accounts": [
        {
          "name": "provider",
          "writable": true,
          "signer": true
        },
        {
          "name": "pool",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "relations": [
            "pool"
          ]
        },
        {
          "name": "providerToken",
          "writable": true
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  108,
                  112
                ]
              },
              {
                "kind": "account",
                "path": "pool"
              },
              {
                "kind": "account",
                "path": "provider"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "initializePool",
      "discriminator": [
        95,
        180,
        10,
        172,
        84,
        174,
        232,
        40
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "oracle"
        },
        {
          "name": "mint"
        },
        {
          "name": "pool",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "pool"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "marginBps",
          "type": "u16"
        },
        {
          "name": "maxPayout",
          "type": "u64"
        }
      ]
    },
    {
      "name": "settleMatch",
      "docs": [
        "El oráculo fija el resultado después del inicio del partido.",
        "Si el local no perdió, se libera la liquidez bloqueada."
      ],
      "discriminator": [
        71,
        124,
        117,
        96,
        191,
        217,
        116,
        24
      ],
      "accounts": [
        {
          "name": "oracle",
          "signer": true,
          "relations": [
            "pool"
          ]
        },
        {
          "name": "pool",
          "writable": true
        },
        {
          "name": "matchAccount",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "localLost",
          "type": "bool"
        }
      ]
    },
    {
      "name": "updatePrice",
      "docs": [
        "El oráculo actualiza el precio de \"pierde el local\" (leído de Polymarket)."
      ],
      "discriminator": [
        61,
        34,
        117,
        155,
        75,
        34,
        123,
        208
      ],
      "accounts": [
        {
          "name": "oracle",
          "signer": true,
          "relations": [
            "pool"
          ]
        },
        {
          "name": "pool",
          "writable": true
        },
        {
          "name": "matchAccount",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "loseProbBps",
          "type": "u16"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "lpPosition",
      "discriminator": [
        105,
        241,
        37,
        200,
        224,
        2,
        252,
        90
      ]
    },
    {
      "name": "matchAccount",
      "discriminator": [
        235,
        36,
        243,
        39,
        81,
        16,
        144,
        87
      ]
    },
    {
      "name": "policy",
      "discriminator": [
        222,
        135,
        7,
        163,
        235,
        177,
        33,
        68
      ]
    },
    {
      "name": "pool",
      "discriminator": [
        241,
        154,
        109,
        4,
        17,
        177,
        109,
        188
      ]
    }
  ],
  "events": [
    {
      "name": "liquidityDeposited",
      "discriminator": [
        218,
        155,
        74,
        193,
        59,
        66,
        94,
        122
      ]
    },
    {
      "name": "matchSettledEvent",
      "discriminator": [
        56,
        219,
        213,
        131,
        79,
        126,
        13,
        227
      ]
    },
    {
      "name": "payoutClaimed",
      "discriminator": [
        200,
        39,
        105,
        112,
        116,
        63,
        58,
        149
      ]
    },
    {
      "name": "policyBought",
      "discriminator": [
        142,
        217,
        85,
        122,
        219,
        153,
        95,
        231
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "invalidBps",
      "msg": "Valor en puntos básicos inválido"
    },
    {
      "code": 6001,
      "name": "invalidAmount",
      "msg": "Monto inválido"
    },
    {
      "code": 6002,
      "name": "invalidMatchId",
      "msg": "Id de partido inválido"
    },
    {
      "code": 6003,
      "name": "unauthorized",
      "msg": "Solo el oráculo puede hacer esto"
    },
    {
      "code": 6004,
      "name": "matchSettled",
      "msg": "El partido ya fue liquidado"
    },
    {
      "code": 6005,
      "name": "salesClosed",
      "msg": "La venta cerró: el partido ya empezó"
    },
    {
      "code": 6006,
      "name": "slippageExceeded",
      "msg": "La prima superó el máximo aceptado"
    },
    {
      "code": 6007,
      "name": "insufficientLiquidity",
      "msg": "El pool no tiene liquidez libre suficiente"
    },
    {
      "code": 6008,
      "name": "matchNotStarted",
      "msg": "El partido no ha empezado"
    },
    {
      "code": 6009,
      "name": "matchNotSettled",
      "msg": "El partido no ha sido liquidado"
    },
    {
      "code": 6010,
      "name": "noPayout",
      "msg": "El local no perdió: no hay pago"
    },
    {
      "code": 6011,
      "name": "alreadyClaimed",
      "msg": "La póliza ya fue reclamada"
    },
    {
      "code": 6012,
      "name": "overflow",
      "msg": "Desbordamiento aritmético"
    }
  ],
  "types": [
    {
      "name": "liquidityDeposited",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "provider",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "lpPosition",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pool",
            "type": "pubkey"
          },
          {
            "name": "provider",
            "type": "pubkey"
          },
          {
            "name": "deposited",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "matchAccount",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pool",
            "type": "pubkey"
          },
          {
            "name": "matchId",
            "type": "string"
          },
          {
            "name": "kickoffTs",
            "type": "i64"
          },
          {
            "name": "loseProbBps",
            "type": "u16"
          },
          {
            "name": "priceUpdatedTs",
            "type": "i64"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "matchStatus"
              }
            }
          },
          {
            "name": "localLost",
            "type": "bool"
          },
          {
            "name": "totalExposure",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "matchSettledEvent",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "matchAccount",
            "type": "pubkey"
          },
          {
            "name": "localLost",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "matchStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "settled"
          }
        ]
      }
    },
    {
      "name": "payoutClaimed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "payout",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "policy",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "matchAccount",
            "type": "pubkey"
          },
          {
            "name": "payout",
            "type": "u64"
          },
          {
            "name": "premium",
            "type": "u64"
          },
          {
            "name": "claimed",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "policyBought",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "matchAccount",
            "type": "pubkey"
          },
          {
            "name": "payout",
            "type": "u64"
          },
          {
            "name": "premium",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "pool",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "oracle",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "marginBps",
            "type": "u16"
          },
          {
            "name": "maxPayout",
            "type": "u64"
          },
          {
            "name": "totalLiquidity",
            "type": "u64"
          },
          {
            "name": "locked",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
