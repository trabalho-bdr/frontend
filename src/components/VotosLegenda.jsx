import LegendaLocal from './LegendaLocal.jsx';
import LegendaRelato from './LegendaRelato.jsx';
export default function VotosLegenda(props) {
  return <LegendaLocal {...props} fallback={<LegendaRelato {...props} />} />;
}
