import CostStory from '../features/questions/q01_custo_cadeira/story/CostStory.jsx';
import './question-one.css';

export default function QuestionOneShell() {
  return (
    <article className="q1-shell">
      <header className="q1-shell-heading">
        <span>ARQUIVO DA DEMOCRACIA / INVESTIGAÇÃO 01</span>
        <h1>O custo financeiro por cadeira</h1>
        <p>Qual o custo financeiro por cadeira?</p>
      </header>
      <CostStory />
    </article>
  );
}
