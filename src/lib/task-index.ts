import index from "../content/task-index.json";
import type { PublicExercise } from "../content/task-types";

export const publicExercises=index as PublicExercise[];
export const publicExerciseById=new Map(publicExercises.map(exercise=>[exercise.id,exercise]));
