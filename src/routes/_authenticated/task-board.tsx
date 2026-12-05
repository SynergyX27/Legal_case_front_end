import {createFileRoute} from '@tanstack/react-router';
import {TaskBoard} from '@/components/taskboard/task-board';
export const Route=createFileRoute('/_authenticated/task-board')({component:TaskBoard});
