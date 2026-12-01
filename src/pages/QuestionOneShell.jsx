import CostStory from '../features/questions/q01_custo_cadeira/story/CostStory.jsx';
import './question-one.css';

export default function QuestionOneShell({ onGo }) {
  return (
    <article className="q1-shell">
      <header className="q1-shell-heading">
        <span>ARQUIVO DA DEMOCRACIA / INVESTIGAÇÃO 01</span>
        <h1>Quanto custa conquistar uma cadeira?</h1>
      </header>
      <CostStory onGo={onGo} />
    </article>
  );
}
