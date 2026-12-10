import { useMemo, useRef, useState } from 'react';
import { useApp } from '../state/store';
import { useFeedback } from '../ui/feedback';
import { Button, Notice } from '../ui/ui';
import { aplicarJottaV, importarJottaV, tipoArquivoJottaV, type ResultadoJottaV } from '../import/jottav';

/** Botão "Importar do JottaV": lê o cardapio.json (e o config.json, se escolhido junto), mostra a prévia e aplica. */
export default function ImportarJottaV() {
  const { state, act } = useApp();
  const { toast, confirm } = useFeedback();
  const ref = useRef<HTMLInputElement>(null);
  const [res, setRes] = useState<ResultadoJottaV | null>(null);
  const [nomes, setNomes] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  async function ler(files: FileList | null) {
    setErro(null);
    setRes(null);
    if (!files?.length) return;
    try {
      let cardapio: unknown;
      let config: unknown;
      for (const f of Array.from(files).slice(0, 2)) {
        if (f.size > 5 * 1024 * 1024) throw new Error(`${f.name} é grande demais para ser o cardápio do JottaV.`);
        let dados: unknown;
        try {
          dados = JSON.parse(await f.text());
        } catch {
          throw new Error(`Não consegui ler ${f.name}. Escolha o cardapio.json do site do JottaV.`);
        }
        const tipo = tipoArquivoJottaV(dados);
        if (tipo === 'cardapio') cardapio = dados;
        else if (tipo === 'config') config = dados;
      }
      if (!cardapio) throw new Error('Faltou o cardapio.json. Escolha o cardapio.json (e, se quiser, o config.json junto).');
      const nomesLidos = Array.from(files).slice(0, 2).map((f) => f.name.trim()).filter(Boolean);
      setNomes(nomesLidos.length ? nomesLidos.join(' e ') : 'cardapio.json');
      setRes(importarJottaV(cardapio, config));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.');
    }
  }

  // quantos produtos entrariam agora (o mesmo arquivo de novo não traz nada)
  const novos = useMemo(
    () => (res ? aplicarJottaV({ produtos: state.lista.produtos, categorias: state.lista.categorias, loja: state.loja }, res).registro.adicionados.length : 0),
    [res, state.lista.produtos, state.lista.categorias, state.loja],
  );

  async function aplicar() {
    if (!res) return;
    const a = aplicarJottaV({ produtos: state.lista.produtos, categorias: state.lista.categorias, loja: state.loja }, res);
    if (a.registro.adicionados.length === 0) {
      toast('Nada novo para importar: todos os produtos deste arquivo já estão na lista.', 'info');
      return;
    }
    const ok = await confirm({
      titulo: 'Aplicar a importação do JottaV?',
      mensagem: (
        <>
          <p>
            Entram <strong>{a.registro.adicionados.length}</strong> produtos{a.repetidos.length ? <> ({a.repetidos.length} já existiam e ficam como estão)</> : null}. Dados da loja só entram onde estão vazios.
          </p>
          <p className="muted">Nada é excluído. Desfazer tira os produtos; os dados da loja e os extras ficam.</p>
        </>
      ),
      confirmar: 'Aplicar importação',
    });
    if (!ok) return;
    act.importacao(a.produtos, a.categorias, a.registro);
    act.loja(a.lojaPatch);
    act.config((c) => ({ ...c, restaurante: a.restaurante }));
    toast(`Importação concluída: ${a.registro.resumo}.`);
    setRes(null);
  }

  const x = res?.restaurante;
  const tiles: [string, number][] = res && x
    ? [
        ['Produtos', res.produtos.length],
        ['Categorias', res.categorias.length],
        ['Ocultos', res.ocultos.length],
        ['Adicionais', x.adicionais.length],
        ['Combos', x.combos.length],
        ['Monte o seu', x.monteSeu.length],
        ['Bairros', x.bairros.length],
        ['Fotos', x.fotos.length],
      ]
    : [];

  return (
    <section className="card">
      <div className="card-head">
        <h2>Importar do JottaV</h2>
        {!res && (
          <Button variant="secondary" icon="file" onClick={() => ref.current?.click()}>
            Importar do JottaV (arquivo cardapio.json)
          </Button>
        )}
      </div>
      <p className="muted small">Escolha o cardapio.json do site antigo. Para trazer também horário, entrega e WhatsApp, escolha o config.json junto. Senhas do arquivo não são lidas.</p>
      <input ref={ref} type="file" accept=".json,application/json" multiple hidden onChange={(e) => { ler(e.target.files); e.target.value = ''; }} />
      {erro && <Notice tone="bad">{erro}</Notice>}
      {res && (
        <>
          <p className="small">
            Prévia do arquivo <strong>{nomes}</strong>
          </p>
          {novos === 0 && (
            <Notice tone="info">
              <strong>Nada novo para importar.</strong> Todos os {res.produtos.length} produtos deste arquivo já estão na lista.
            </Notice>
          )}
          <div className="tiles">
            {tiles.map(([label, valor]) => (
              <div key={label} className="tile">
                <strong>{valor}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <ul className="drop-notes">
            {res.relatorio.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <div className="row-gap">
            <Button variant={novos === 0 ? 'secondary' : 'ghost'} onClick={() => setRes(null)}>
              {novos === 0 ? 'Fechar prévia' : 'Cancelar'}
            </Button>
            {novos > 0 && (
              <Button icon="check" onClick={aplicar}>
                Importar {novos} produto{novos === 1 ? '' : 's'}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
