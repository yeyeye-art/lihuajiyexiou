import React, { lazy, Suspense, useEffect, useState } from 'react';
import { PageTitle } from '../components/PageTitle';
import { PageSkeleton } from '../components/PageSkeleton';

const Workbench = lazy(() => import('../features/workbench/Workbench'));
const Create = lazy(() => import('./Create').then((m) => ({ default: m.Create })));
const Story = lazy(() => import('./Story').then((m) => ({ default: m.Story })));

interface EmbroideryStudioProps {
  param: string;
}

export const EmbroideryStudio: React.FC<EmbroideryStudioProps> = ({ param }) => {
  const isWorkbench = param === 'workbench';
  const isStory = param === 'text';
  const [visitedWorkbench, setVisitedWorkbench] = useState(isWorkbench);
  const [visitedStory, setVisitedStory] = useState(isStory);
  const [visitedPhoto, setVisitedPhoto] = useState(!isStory && !isWorkbench);
  const [photoId, setPhotoId] = useState(isStory ? '' : param);

  useEffect(() => {
    if (isWorkbench) setVisitedWorkbench(true);
    else if (isStory) setVisitedStory(true);
    else if (!isWorkbench) {
      setVisitedPhoto(true);
      setPhotoId(param);
    }
  }, [isStory, isWorkbench, param]);

  return (
    <div className="embroidery-studio">
      <PageTitle
        title="译绣 · 把灵感绣出来"
        sub="一张照片，一段故事，都可以成为你的绣稿。选择一种方式开始。"
      />
      <nav className="studio-modes" aria-label="译绣功能">
        <a href="#create" aria-current={!isStory && !isWorkbench ? 'page' : undefined}>
          <strong>照片转化</strong>
          <span>从图片提取线色，生成绣稿与针路</span>
        </a>
        <a href="#create/text" aria-current={isStory ? 'page' : undefined}>
          <strong>故事译绣</strong>
          <span>从文字选择纹样，继续制作绣稿</span>
        </a>
        <a href="#create/workbench" aria-current={isWorkbench ? 'page' : undefined}>
          <strong>专业工作台</strong>
          <span>编辑图层、调整对象并保存工程</span>
        </a>
        <a href="./workbench/"><strong>小梨工艺工作台</strong><span>分析区域、比较针迹并导出工艺图纸</span></a>
      </nav>
      <div hidden={!isWorkbench}>
        {(isWorkbench || visitedWorkbench) && (
          <Suspense fallback={<PageSkeleton />}>
            <Workbench />
          </Suspense>
        )}
      </div>
      {/* Keep visited tools mounted so switching modes retains unfinished work. */}
      <section hidden={isStory || isWorkbench} aria-label="照片转化工作区">
        <Suspense fallback={<PageSkeleton />}>
          {(visitedPhoto || (!isStory && !isWorkbench)) && (
            <Create
              key={(isStory || isWorkbench ? photoId : param) === 'story' ? 'story' : 'photo'}
              id={isStory || isWorkbench ? photoId : param}
              active={!isStory && !isWorkbench}
            />
          )}
        </Suspense>
      </section>
      <section hidden={!isStory} aria-label="故事译绣工作区">
        <Suspense fallback={<PageSkeleton />}>{(visitedStory || isStory) && <Story />}</Suspense>
      </section>
    </div>
  );
};

