import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

// TODO: this will grow a header/nav shell around the router-outlet -- see
// the "app layout and navigation" step in Docs/implementation-plan.md.
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {}
