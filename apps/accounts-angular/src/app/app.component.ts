import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { isPagesDemo, movementsUrl } from '../pages-demo';
@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly isPagesDemo = isPagesDemo;
  readonly movementsUrl = movementsUrl;
}
