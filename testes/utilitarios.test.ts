import {
  criarDescritoresSintaticosDom,
  criarSimbolosDom,
  extrairImportacoesDeDom,
  extrairMensagemErro,
  normalizarCodigoParaLinhas,
  registrarImportacoesDeDomNoAvaliador,
} from '../fontes/pitugues-script';

describe('Utilitarios do runtime Pitugues', () => {
  it('normaliza quebras de linha em formato de vetor', () => {
    const codigo = 'linha1\r\nlinha2\rlinha3\nlinha4';

    expect(normalizarCodigoParaLinhas(codigo)).toEqual(['linha1', 'linha2', 'linha3', 'linha4']);
  });

  it('extrai mensagem de Error', () => {
    expect(extrairMensagemErro(new Error('falhou'))).toBe('falhou');
  });

  it('retorna texto recebido diretamente', () => {
    expect(extrairMensagemErro('erro direto')).toBe('erro direto');
  });

  it('serializa objetos desconhecidos como JSON', () => {
    expect(extrairMensagemErro({ codigo: 500, detalhe: 'quebra' })).toBe('{"codigo":500,"detalhe":"quebra"}');
  });

  it('extrai importacao de dom e preserva o restante do codigo', () => {
		const codigo = [
			'importar { bind, document, alert } de dom',
			'escreva("ok")'
		].join('\n');
    const resultado = extrairImportacoesDeDom(codigo);

    expect(resultado.simbolosImportados).toEqual(['bind', 'document', 'alert']);
		expect(normalizarCodigoParaLinhas(resultado.codigoSemImportacoes)).toEqual(
			['', 'escreva("ok")']
		);
	});

  it('preserva quantidade de linhas ao remover importacao multi-linha', () => {
    const codigo = [
      'importar {',
      '  bind,',
			'  document,',
      '  alert',
      '} de dom',
      'escreva("ok")',
    ].join('\n');
		const resultado = extrairImportacoesDeDom(codigo);

    expect(resultado.simbolosImportados).toEqual(['bind', 'document', 'alert']);
		expect(normalizarCodigoParaLinhas(resultado.codigoSemImportacoes)).toEqual(
			['', '', '', '', '', 'escreva("ok")']
		);
  });

  it('consolida simbolos repetidos de dom sem duplicar', () => {
    const codigo = [
      'importar { bind, document } de dom',
      'importar { document, alert } de dom',
      'escreva("ok")',
    ].join('\n');

    const resultado = extrairImportacoesDeDom(codigo);

    expect(resultado.simbolosImportados).toEqual(['bind', 'document', 'alert']);
  });

  it('cria descritores sintaticos para os simbolos de dom', () => {
    const descritores = criarDescritoresSintaticosDom();

    expect(Object.keys(descritores)).toEqual([
      'bind',
      'document',
      'alert',
      'querySelector',
      'addEventListener',
    ]);
    expect(descritores.bind.subElementos).toHaveLength(3);
    expect(descritores.alert.subElementos).toHaveLength(1);
    expect(descritores.querySelector.subElementos).toHaveLength(1);
    expect(descritores.addEventListener.subElementos).toHaveLength(3);
  });

  it('injeta simbolos de dom no avaliador sintatico durante a inicializacao dos escopos', () => {
    const definicoes: Array<{ nome: string; tipo: string }> = [];
    const avaliadorSimulado = {
      pilhaEscopos: {
        definirInformacoesVariavel: (nome: string, informacoes: { tipo: string }) => {
          definicoes.push({ nome, tipo: informacoes.tipo });
        },
      },
      inicializarPilhaEscopos() {
        // Simula comportamento minimo do avaliador real.
      },
    };

    registrarImportacoesDeDomNoAvaliador(avaliadorSimulado, ['bind', 'alert']);
    avaliadorSimulado.inicializarPilhaEscopos();

    expect(definicoes).toEqual([
      { nome: 'bind', tipo: 'qualquer' },
      { nome: 'alert', tipo: 'qualquer' },
    ]);
  });

  describe('querySelector e addEventListener do modulo dom', () => {
    type FuncaoDom = (...argumentos: unknown[]) => unknown;

    beforeEach(() => {
      document.body.innerHTML = '<button id="meu-botao">Clique</button>';
      // Sem o UMD da Delegua, criarSimbolosDom expoe funcoes comuns cujo
      // primeiro argumento e o visitante, como nas FuncaoPadrao reais.
      // @ts-expect-error ajuste explicito para cenario de teste.
      window.Delegua = undefined;
    });

    it('querySelector retorna o elemento correspondente ao seletor', () => {
      const simbolos = criarSimbolosDom({});
      const querySelector = simbolos.querySelector as FuncaoDom;

      expect(querySelector(null, '#meu-botao')).toBe(
        document.getElementById('meu-botao')
      );
    });

    it('querySelector retorna nulo quando nenhum elemento corresponde', () => {
      const simbolos = criarSimbolosDom({});
      const querySelector = simbolos.querySelector as FuncaoDom;

      expect(querySelector(null, '#nao-existe')).toBeNull();
    });

    it('elemento retornado aceita addEventListener com callback Pitugues', async () => {
      const interpretador = { nome: 'interpretador-fake' };
      const simbolos = criarSimbolosDom(interpretador);
      const querySelector = simbolos.querySelector as FuncaoDom;
      const botao = querySelector(null, '#meu-botao') as HTMLElement;
      const callback = { chamar: jest.fn().mockResolvedValue(null) };

      botao.addEventListener('click', callback as unknown as EventListener);
      botao.dispatchEvent(new Event('click'));
      await Promise.resolve();

      expect(callback.chamar).toHaveBeenCalledTimes(1);
      expect(callback.chamar.mock.calls[0][0]).toBe(interpretador);
      expect(callback.chamar.mock.calls[0][1][0]).toBeInstanceOf(Event);
    });

    it('addEventListener importado registra evento no elemento ja selecionado', async () => {
      const interpretador = { nome: 'interpretador-fake' };
      const simbolos = criarSimbolosDom(interpretador);
      const querySelector = simbolos.querySelector as FuncaoDom;
      const addEventListener = simbolos.addEventListener as FuncaoDom;
      const botao = querySelector(null, '#meu-botao') as HTMLElement;
      const callback = { chamar: jest.fn().mockResolvedValue(null) };

      addEventListener(null, botao, 'click', callback);
      botao.dispatchEvent(new Event('click'));
      await Promise.resolve();

      expect(callback.chamar).toHaveBeenCalledTimes(1);
      expect(callback.chamar.mock.calls[0][0]).toBe(interpretador);
    });
  });
});
