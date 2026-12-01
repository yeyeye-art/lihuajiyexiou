import rows from './storage-guide.json';

export function StorageGuide() {
  return <>
    <h2>数据保存与换机</h2>
    <table className="storage-guide">
      <thead><tr><th scope="col">常见问题</th><th scope="col">保存与操作</th></tr></thead>
      <tbody>{rows.map(([question, answer]) =>
        <tr key={question}><th scope="row">{question}</th><td>{answer}</td></tr>
      )}</tbody>
    </table>
  </>;
}
