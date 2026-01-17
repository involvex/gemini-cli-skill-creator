import React from 'react';

export interface {{pascalCase name}}Props {
  heading?: string;
}

export const {{pascalCase name}}: React.FC<{{pascalCase name}}Props> = ({ heading = '{{name}} component' }) => {
  return <div>{heading}</div>;
};
