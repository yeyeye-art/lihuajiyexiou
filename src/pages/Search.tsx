import React, { useState, useEffect } from 'react';
import { loadSearchCatalog, loadProducts, matchesPattern } from '../utils/catalog';
import { PageTitle } from '../components/PageTitle';
import { PatternCard } from '../components/PatternCard';
import { ProductCard } from '../components/ProductCard';
import { Icon } from '../components/Icon';
import { safeLink } from '../utils/download';
import type { SuxiuKnowledgeItem, PracticeKnowledge } from '../types';

interface SearchProps {
  query?: string;
}

async function searchPatterns(q: string) {
  return (await loadSearchCatalog()).filter(p => matchesPattern(p, q)).sort((a, b) =>
    Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || (b.sortWeight || 0) - (a.sortWeight || 0));
}

async function searchProducts(q: string) {
  return (await loadProducts()).filter(p => (p.title + p.category).toLowerCase().includes(q));
}

async function searchPractice(q: string): Promise<PracticeKnowledge[]> {
  const { knowledge } = await import('../assets-proxy/knowledge-store.js');
  return knowledge.filter((k: PracticeKnowledge) => (k.title + (k.tags || '') + k.body).toLowerCase().includes(q));
}

async function searchKnowledge(q: string): Promise<SuxiuKnowledgeItem[]> {
  const { searchSuxiuKnowledge } = await import('../assets-proxy/suxiu-store.js');
  return searchSuxiuKnowledge(q);
}

async function searchVideos(q: string) {
  const { stitchVideoStore } = await import('../assets-proxy/stitch-video-store.js');
  const lab = await import('../assets-proxy/stitch-lab.js');
  lab.ensureStitchStyles?.();
  return stitchVideoStore.search(q);
}

async function searchTools(q: string) {
  const { digitalToolStore, ensureDigitalToolsStyles } = await import('../assets-proxy/digital-tools-store.js');
  ensureDigitalToolsStyles?.();
  return digitalToolStore.search(q);
}

function useSearchGroup<T>(query: string, label: string, search: (query: string) => Promise<T[]>) {
  const [rows, setRows] = useState<T[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(query ? 'loading' : 'ready');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!query) return;
    let active = true;
    search(query).then(matches => {
      if (active) {
        setRows(matches);
        setStatus('ready');
      }
    }).catch(() => {
      if (active) setStatus('error');
    });
    return () => { active = false; };
  }, [query, search, attempt]);
  function retry() {
    setStatus('loading');
    setAttempt(n => n + 1);
  }
  return { rows, label, status, retry };
}

export const Search: React.FC<SearchProps> = ({ query = '' }) => (
  <SearchResults key={query.trim()} query={query.trim()} />
);

function SearchResults({ query }: { query: string }) {
  const q = query.toLowerCase();
  const patterns = useSearchGroup(q, '灵感图录', searchPatterns);
  const products = useSearchGroup(q, '文创目录', searchProducts);
  const knowledge = useSearchGroup(q, '苏绣知识', searchKnowledge);
  const practice = useSearchGroup(q, '针法与知识', searchPractice);
  const videos = useSearchGroup<any>(q, '课程与影像', searchVideos);
  const tools = useSearchGroup<any>(q, '数字刺绣工具', searchTools);
  const groups = [patterns, products, knowledge, practice, videos, tools];
  const loading = groups.some(group => group.status === 'loading');
  const errors = groups.filter(group => group.status === 'error');
  const matchedPatterns = patterns.rows;
  const matchedProducts = products.rows;
  const officialKnowledge = knowledge.rows;
  const matchedPractice = practice.rows;
  const courses = videos.rows.filter(row => row.sourceType === 'official-course');
  const mediaVideos = videos.rows.filter(row => row.sourceType !== 'official-course');
  const digitalTools = tools.rows;

  const learningTerms = ['学习路径', '套针学习', '滚针学习', '今日学一针'];
  const hasLearningQuery = learningTerms.some((term) => q.includes(term));
  const learningTargets = q.includes('滚针') ? ['gun'] : q.includes('套针') ? ['tao'] : ['tao', 'gun'];

  const hasAnyResults =
    hasLearningQuery ||
    matchedPatterns.length > 0 ||
    matchedProducts.length > 0 ||
    matchedPractice.length > 0 ||
    officialKnowledge.length > 0 ||
    courses.length > 0 ||
    mediaVideos.length > 0 ||
    digitalTools.length > 0;

  return (
    <>
      <PageTitle
        title="寻一份灵感"
        sub={
          query
            ? `关于“${query}”的绣品、针法与纹样。`
            : '搜索绣品、针法、灵感，从一个词开始。'
        }
      />

      {!query && (
        <div className="row">
          <a className="btn" href={`#search/${encodeURIComponent('花')}`}>
            花卉纹样
          </a>
          <a className="btn" href={`#search/${encodeURIComponent('套针')}`}>
            套针练习
          </a>
          <a className="btn" href={`#search/${encodeURIComponent('眼罩')}`}>
            苏绣眼罩
          </a>
        </div>
      )}

      {loading && <p className="status">正在搜索相关内容…</p>}

      {errors.map(group => (
        <section className="search-section" key={group.label}>
          <h2>{group.label}</h2>
          <p role="status">{group.label}加载失败。</p>
          <button className="btn" onClick={group.retry}>重试{group.label}</button>
        </section>
      ))}

      {hasLearningQuery && (
        <section className="search-section">
          <h2>今日学一针 · 学习路径</h2>
          <div className="grid">
            {learningTargets.map((pathId) => (
              <article key={pathId} className="card learning-search-result">
                <p className="small">针法学习导览</p>
                <h3>{pathId === 'tao' ? '套针' : '滚针'} · 从真实教学到数字拆针</h3>
                <p>官方课程、知识档案、数字针迹、作品观察与机器刺绣拓展。</p>
                <a className="btn" href={`#ar/learn-${pathId}`}>
                  进入{pathId === 'tao' ? '套针' : '滚针'}学习路径 →
                </a>
              </article>
            ))}
          </div>
        </section>
      )}

      {officialKnowledge.length > 0 && (
        <section className="search-section">
          <h2>苏绣知识 · {officialKnowledge.length}条</h2>
          <div className="grid search-knowledge">
            {officialKnowledge.slice(0, 3).map((k) => (
              <article className="card" key={k.id}>
                <h3>{k.title}</h3>
                <p>{k.summary}</p>
                <p className="small">
                  官方来源核验 ·{' '}
                  <a href={`#guide/${encodeURIComponent(k.id)}`}>查看详情</a>
                </p>
              </article>
            ))}
          </div>
          <a className="text-link" href={`#guide/${encodeURIComponent(query)}`}>
            查看全部知识 <Icon name="arrow" />
          </a>
        </section>
      )}

      {matchedPatterns.length > 0 && (
        <section className="search-section">
          <h2>灵感图录 · {matchedPatterns.length}份</h2>
          <div className="grid four">
            {matchedPatterns.slice(0, 4).map((p) => (
              <PatternCard key={p.id} pattern={p} />
            ))}
          </div>
          <a className="text-link" href={`#library/${encodeURIComponent(query)}`}>
            查看全部纹样 <Icon name="arrow" />
          </a>
        </section>
      )}

      {matchedProducts.length > 0 && (
        <section className="search-section">
          <h2>梨花绣馆 · {matchedProducts.length}件</h2>
          <div className="grid four">
            {matchedProducts.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
          <a className="text-link" href={`#gallery/${encodeURIComponent(query)}`}>
            查看全部文创 <Icon name="arrow" />
          </a>
        </section>
      )}

      {matchedPractice.length > 0 && (
        <section className="search-section">
          <h2>针法与知识</h2>
          <div className="grid search-knowledge">
            {matchedPractice.slice(0, 3).map((k, i) => (
              <article className="card" key={i}>
                <h3>{k.title}</h3>
                <p>{k.body}</p>
                <a className="text-link" href="#ar">
                  进入基础课堂 <Icon name="arrow" />
                </a>
              </article>
            ))}
          </div>
        </section>
      )}

      {courses.length > 0 && (
        <section className="search-section">
          <h2>官方课程 · {courses.length}门</h2>
          <div className="grid">
            {courses.map((c, i) => (
              <article className="card" key={i}>
                <h3>{c.title}</h3>
                <p>{c.organization}</p>
                <a className="btn" href="#ar/mooc-suxiu">
                  进入课程导览
                </a>
              </article>
            ))}
          </div>
        </section>
      )}

      {mediaVideos.length > 0 && (
        <section className="search-section">
          <h2>官方影像与资料 · {mediaVideos.length}条</h2>
          <div className="grid two">
            {mediaVideos.map((v, i) => (
              <article className="card" key={i}>
                <h3>{v.title}</h3>
                <p className="small">{v.organization || v.publisher}</p>
                <a className="btn" href={safeLink(v.url)} target="_blank" rel="noopener noreferrer">
                  观看官方原片
                </a>
              </article>
            ))}
          </div>
        </section>
      )}

      {digitalTools.length > 0 && (
        <section className="search-section">
          <h2>数字刺绣工具 · {digitalTools.length}项</h2>
          <div className="grid">
            {digitalTools.map((t, i) => (
              <article className="card" key={i}>
                <h3>{t.name}</h3>
                <p>{t.summary}</p>
                <a className="btn" href="#ar">
                  前往数字工具
                </a>
              </article>
            ))}
          </div>
        </section>
      )}

      {query && !loading && errors.length === 0 && !hasAnyResults && (
        <div className="empty">
          <p>暂未找到相关内容，试试“花”“套针”或“眼罩”。</p>
          <a className="btn" href="#library">
            浏览全部纹样
          </a>
        </div>
      )}
    </>
  );
}
