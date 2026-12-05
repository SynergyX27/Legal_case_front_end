import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { TaskDetailsDock } from '../components/taskboard/task-details-dock';
afterEach(() => { cleanup(); vi.useRealTimers(); });
it('keeps closing content inert until the exit transition completes', () => {
 vi.useFakeTimers();
 const {rerender}=render(<TaskDetailsDock open onClose={()=>{}}>Assignment details</TaskDetailsDock>);
 rerender(<TaskDetailsDock open={false} onClose={()=>{}}>{null}</TaskDetailsDock>);
 const closing=screen.getByRole('complementary',{hidden:true});
 expect(closing).toHaveAttribute('inert');
 expect(closing).toHaveAttribute('aria-hidden','true');
 expect(closing).toHaveTextContent('Assignment details');
 act(()=>vi.advanceTimersByTime(280));
 expect(screen.queryByRole('complementary',{hidden:true})).not.toBeInTheDocument();
});
it('cancels a pending exit when another assignment is opened', () => {
 vi.useFakeTimers();
 const {rerender}=render(<TaskDetailsDock open onClose={()=>{}}>First assignment</TaskDetailsDock>);
 rerender(<TaskDetailsDock open={false} onClose={()=>{}}>{null}</TaskDetailsDock>);
 act(()=>vi.advanceTimersByTime(100));
 rerender(<TaskDetailsDock open onClose={()=>{}}>Next assignment</TaskDetailsDock>);
 act(()=>vi.advanceTimersByTime(300));
 expect(screen.getByRole('complementary')).toHaveTextContent('Next assignment');
 expect(screen.getByRole('complementary')).not.toHaveAttribute('inert');
});
