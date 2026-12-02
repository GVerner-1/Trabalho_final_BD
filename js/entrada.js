import { createInterface } from 'node:readline'

const terminal = createInterface({ input: process.stdin, output: process.stdout })
const linhas = terminal[Symbol.asyncIterator]()

export async function ler(pergunta, atual) {
  const sugestao = atual === undefined ? '' : ` [${atual}]`
  process.stdout.write(`${pergunta}${sugestao}: `)
  const { value, done } = await linhas.next()
  if (done) throw new Error('Entrada encerrada.')
  return value.trim() || String(atual ?? '')
}

export async function texto(campo, limite, atual) {
  const valor = await ler(campo, atual)
  if (!valor || [...valor].length > limite) {
    throw new Error(`${campo} deve ter entre 1 e ${limite} caracteres.`)
  }
  return valor
}

export async function inteiro(campo, maximo = 2147483647, atual) {
  const valor = await ler(campo, atual)
  const numero = Number(valor)
  if (!/^\d+$/.test(valor) || numero < 1 || numero > maximo) {
    throw new Error(`${campo} deve ser um inteiro entre 1 e ${maximo}.`)
  }
  return numero
}

export function fecharEntrada() {
  terminal.close()
}
